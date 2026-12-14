package com.peevue.android

import android.app.Application
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.*

const val SITE = "https://peevue.com"
private const val AUTH = "https://tiadxpijawiiljzybydl.supabase.co"

fun JSONObject.s(k: String) = if (isNull(k)) "" else optString(k)

fun JSONObject.rows(k: String): List<JSONObject> {
    val a = optJSONArray(k) ?: return emptyList()
    return List(a.length()) { a.getJSONObject(it) }
}

fun JSONObject.strings(k: String): List<String> {
    val a = optJSONArray(k) ?: return emptyList()
    return List(a.length()) { a.getString(it) }
}

fun json(vararg fields: Pair<String, Any?>) =
    JSONObject().apply { fields.forEach { put(it.first, it.second ?: JSONObject.NULL) } }

fun JSONObject.body() = toString().toRequestBody("application/json".toMediaType())

fun multipart(
    field: String,
    value: JSONObject,
    images: List<ByteArray>,
    receipt: String? = null,
): RequestBody {
    require(images.size <= if (field == "profile") 1 else 5)
    return MultipartBody.Builder()
        .setType(MultipartBody.FORM)
        .apply {
            addFormDataPart(field, value.toString())
            if (receipt != null) addFormDataPart("receipt", receipt)
            images.forEachIndexed { i, data ->
                require(data.size <= 2097152)
                addFormDataPart(
                    if (field == "profile") "photo" else "photos",
                    "image$i.jpg",
                    data.toRequestBody("image/jpeg".toMediaType()),
                )
            }
        }
        .build()
}

class Problem(message: String) : IOException(message)

class Service {
    private val client =
        OkHttpClient.Builder()
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .callTimeout(50, TimeUnit.SECONDS)
            .build()
    private val lock = Mutex()
    private var session: JSONObject? = null
    private var key = ""

    private suspend fun execute(req: Request): JSONObject =
        withContext(Dispatchers.IO) {
            client.newCall(req).execute().use { res ->
                val obj = runCatching { JSONObject(res.body?.string().orEmpty()) }.getOrNull()
                if (!res.isSuccessful)
                    throw Problem(
                        if (req.url.host == "peevue.com")
                            obj?.s("error")?.ifBlank { null }
                                ?: "Request failed (${res.code}). Please retry."
                        else "Check your sign-in details and try again."
                    )
                obj ?: throw Problem("No response from PEEVUE. Please retry.")
            }
        }

    private suspend fun exchange(grant: String, fields: JSONObject): JSONObject {
        val data =
            execute(
                Request.Builder()
                    .url("$AUTH/auth/v1/token?grant_type=$grant")
                    .header("apikey", key)
                    .post(fields.body())
                    .build()
            )
        data.getString("access_token")
        data.getString("refresh_token")
        data.getJSONObject("user").getString("id")
        return data
    }

    suspend fun login(email: String, password: String): String =
        lock.withLock {
            val config = execute(Request.Builder().url("$SITE/api/config").build())
            if (config.s("url").trimEnd('/') != AUTH || !config.optBoolean("enabled"))
                throw Problem("Sign-in is unavailable.")
            key = config.getString("key")
            val result = exchange("password", json("email" to email.trim(), "password" to password))
            session = result
            result.getJSONObject("user").getString("id")
        }

    suspend fun logout() =
        lock.withLock {
            val old = session
            session = null
            if (old != null)
                runCatching {
                    execute(
                        Request.Builder()
                            .url("$AUTH/auth/v1/logout?scope=local")
                            .header("apikey", key)
                            .header("Authorization", "Bearer " + old.getString("access_token"))
                            .post(json().body())
                            .build()
                    )
                }
        }

    suspend fun call(path: String, body: RequestBody? = null, member: String? = null): JSONObject {
        require(path.startsWith("/api/"))
        val req = Request.Builder().url(SITE + path).header("Origin", SITE)
        if (member != null)
            lock.withLock {
                var current = session ?: throw Problem("Please sign in again.")
                if (current.getJSONObject("user").s("id") != member)
                    throw Problem("Your account changed.")
                if (current.optLong("expires_at") < System.currentTimeMillis() / 1000 + 90) {
                    current =
                        exchange(
                            "refresh_token",
                            json("refresh_token" to current.getString("refresh_token")),
                        )
                    session = current
                }
                req.header("Authorization", "Bearer " + current.getString("access_token"))
            }
        if (body != null) req.post(body)
        return execute(req.build())
    }
}

class Store(app: Application) : AndroidViewModel(app) {
    var accepted by mutableStateOf(false)
    val api = Service()
    private val prefs = app.getSharedPreferences("local", 0)
    var feed by mutableStateOf(JSONObject())
    var user by mutableStateOf<String?>(null)
    var saved by mutableStateOf(prefs.getStringSet("saved", emptySet()).orEmpty().toSet())
    var hidden by mutableStateOf(prefs.getStringSet("hidden", emptySet()).orEmpty().toSet())
    var muted by mutableStateOf(prefs.getStringSet("muted", emptySet()).orEmpty().toSet())
    var mail by mutableStateOf(JSONObject())
    var blocks by mutableStateOf(emptyList<JSONObject>())
    var profileName by mutableStateOf("Guest")
    var notice by mutableStateOf<String?>(null)
    var busy by mutableStateOf(false)
    var loading by mutableStateOf(false)
    var loadFailed by mutableStateOf(false)
    var draft by mutableStateOf<Draft?>(null)
    var position by mutableStateOf<android.location.Location?>(null)

    fun local(kind: String, items: Set<String>) {
        prefs.edit().putStringSet(kind, items).apply()
        when (kind) {
            "saved" -> saved = items
            "hidden" -> hidden = items
            "muted" -> muted = items
        }
    }

    fun toggle(id: String) = local("saved", if (id in saved) saved - id else saved + id)

    fun visible(venue: String) =
        feed.rows("reviews").filter {
            it.s("venueId") == venue && it.s("id") !in hidden && it.s("profileId") !in muted
        }

    val letters
        get() =
            mail.rows("messages").filter { m ->
                user != null &&
                    (m.s("sender") == user || m.s("recipient") == user) &&
                    blocks.none { it.s("user_id") in listOf(m.s("sender"), m.s("recipient")) }
            }

    val unread
        get() = letters.filter { it.s("recipient") == user && it.s("read_at").isBlank() }

    fun run(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                notice =
                    (e as? Problem)?.message
                        ?: "Couldn’t finish. Check your connection and try again."
            } finally {
                busy = false
            }
        }
    }

    fun reload() {
        if (loading) return
        loading = true
        viewModelScope.launch {
            try {
                feed = api.call("/api/reviews")
                loadFailed = false
            } catch (e: IOException) {
                loadFailed = true
            } finally {
                loading = false
            }
        }
    }

    suspend fun privateCall(path: String, body: RequestBody? = null): JSONObject {
        val owner = user ?: throw Problem("Sign in first.")
        val data = api.call("/api/$path", body, owner)
        if (user != owner) throw CancellationException()
        return data
    }

    private val inboxLock = Mutex()

    suspend fun refreshMail() =
        inboxLock.withLock {
            val owner = user ?: return@withLock
            val list = privateCall("social").rows("blocked")
            val next = privateCall("messages")
            if (next.s("userId") != owner || user != owner) return@withLock
            val previous = unread.map { it.s("id") }
            val initial = mail.length() == 0
            blocks = list
            mail = next
            if (!initial && unread.any { it.s("id") !in previous })
                notice = "New message in your inbox"
        }

    fun clearAccount(delete: Boolean = false) {
        accepted = false
        user = null
        mail = JSONObject()
        blocks = emptyList()
        profileName = "Guest"
        draft = null
        if (delete) for (k in listOf("saved", "muted", "hidden")) local(k, emptySet())
        viewModelScope.launch { api.logout() }
    }

    init {
        reload()
    }
}
