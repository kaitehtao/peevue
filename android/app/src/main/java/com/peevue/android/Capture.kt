package com.peevue.android

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.location.*
import android.net.Uri
import android.os.SystemClock
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Locale
import kotlin.coroutines.resume
import kotlinx.coroutines.*

fun preparePhoto(context: Context, uri: Uri): ByteArray {
    val source = ImageDecoder.createSource(context.contentResolver, uri)
    val bitmap =
        ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val size = info.size
            val ratio = 1600.0 / maxOf(size.width, size.height).coerceAtLeast(1600)
            decoder.setTargetSize(
                (ratio * size.width).toInt().coerceAtLeast(1),
                (ratio * size.height).toInt().coerceAtLeast(1),
            )
        }
    try {
        for (q in listOf(84, 68, 50, 35)) {
            val out = ByteArrayOutputStream()
            if (bitmap.compress(Bitmap.CompressFormat.JPEG, q, out) && out.size() <= 2097152)
                return out.toByteArray()
        }
        throw Problem("Choose a smaller image.")
    } finally {
        bitmap.recycle()
    }
}

@Composable
fun Photos(
    store: Store,
    images: List<ByteArray>,
    max: Int = 5,
    camera: Boolean = true,
    onChange: (List<ByteArray>) -> Unit,
    onCapture: () -> Unit = {},
    auto: Boolean = false,
    onStarted: () -> Unit = {},
) {
    val ctx = LocalContext.current
    var path by rememberSaveable { mutableStateOf<String?>(null) }
    fun add(uris: List<Uri>, file: File? = null) {
        store.run {
            try {
                val data =
                    withContext(Dispatchers.IO) {
                        uris.take(max - images.size).map { preparePhoto(ctx, it) }
                    }
                if (data.isNotEmpty()) {
                    onChange(images + data)
                    if (file != null) onCapture()
                }
            } finally {
                file?.delete()
            }
        }
    }
    val take =
        rememberLauncherForActivityResult(TakePicture()) { ok ->
            path?.let {
                val f = File(it)
                if (ok) add(listOf(Uri.fromFile(f)), f) else f.delete()
            }
            path = null
        }
    val one =
        rememberLauncherForActivityResult(PickVisualMedia()) { uri -> uri?.let { add(listOf(it)) } }
    val many =
        rememberLauncherForActivityResult(PickMultipleVisualMedia(5)) { list ->
            if (list.size + images.size > max)
                store.notice = "Select up to ${max-images.size} more photos."
            else if (list.isNotEmpty()) add(list)
        }
    if (images.size < max)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            fun openCamera() {
                try {
                    val dir = File(ctx.cacheDir, "captures").apply { mkdirs() }
                    val file = File.createTempFile("review", ".jpg", dir)
                    path = file.absolutePath
                    take.launch(FileProvider.getUriForFile(ctx, ctx.packageName + ".photos", file))
                } catch (_: Exception) {
                    store.notice = "Camera unavailable. Choose a photo instead."
                }
            }
            LaunchedEffect(auto) {
                if (auto) {
                    onStarted()
                    openCamera()
                }
            }
            if (camera)
                Button(
                    enabled = !store.busy,
                    onClick = { openCamera() },
                    modifier = Modifier.weight(1f),
                ) {
                    Text("Camera")
                }
            OutlinedButton(
                enabled = !store.busy,
                onClick = {
                    val request = PickVisualMediaRequest(PickVisualMedia.ImageOnly)
                    if (max - images.size == 1) one.launch(request) else many.launch(request)
                },
                modifier = Modifier.weight(1f),
            ) {
                Text("Choose photo")
            }
        }
    images.forEachIndexed { i, bytes ->
        Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Picture(bytes, "Photo ${i+1}", Modifier.size(80.dp))
            TextButton(
                enabled = !store.busy,
                onClick = { onChange(images.filterIndexed { index, _ -> index != i }) },
            ) {
                Text("Remove photo ${i+1}")
            }
        }
    }
}

fun distance(origin: Location, lat: Double, lng: Double): Float {
    if (!lat.isFinite() || !lng.isFinite()) return Float.MAX_VALUE
    val result = FloatArray(1)
    Location.distanceBetween(origin.latitude, origin.longitude, lat, lng, result)
    return result[0]
}

@SuppressLint("MissingPermission")
private suspend fun locate(context: Context): Location? {
    val manager = context.getSystemService(LocationManager::class.java) ?: return null
    val providers = manager.getProviders(true).filter { it in listOf("fused", "network", "gps") }
    return withTimeoutOrNull(16000) {
        kotlinx.coroutines.coroutineScope {
            val channel = kotlinx.coroutines.channels.Channel<Location?>(providers.size)
            val jobs =
                providers.map { provider ->
                    launch {
                        val result =
                            try {
                                suspendCancellableCoroutine<Location?> { c ->
                                    val signal = CancellationSignal()
                                    c.invokeOnCancellation { signal.cancel() }
                                    LocationManagerCompat.getCurrentLocation(
                                        manager,
                                        provider,
                                        signal,
                                        context.mainExecutor,
                                    ) { v ->
                                        if (c.isActive) c.resume(v)
                                    }
                                }
                            } catch (_: Exception) {
                                null
                            }
                        channel.trySend(result)
                    }
                }
            var best: Location? = null
            for (i in providers.indices) {
                val value =
                    withTimeoutOrNull(if (best != null) 2200L else 15000L) { channel.receive() }
                        ?: continue
                if (SystemClock.elapsedRealtimeNanos() - value.elapsedRealtimeNanos > 60000000000L)
                    continue
                if (best == null || value.accuracy < best.accuracy) best = value
                if (value.accuracy <= 25) break
            }
            jobs.forEach { it.cancel() }
            best
        }
    }
}

@Composable
fun locationAction(store: Store, onFix: suspend (Location) -> Unit): () -> Unit {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val latest by rememberUpdatedState(onFix)
    var searching by remember { mutableStateOf(false) }
    var explain by rememberSaveable { mutableStateOf(false) }
    fun request() {
        if (searching) return
        searching = true
        scope.launch {
            try {
                val pos =
                    locate(ctx)
                        ?: throw Problem(
                            "Location unavailable. Search or enter the place manually."
                        )
                latest(pos)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                store.notice =
                    (e as? Problem)?.message ?: "Location unavailable. Enter the place manually."
            } finally {
                searching = false
            }
        }
    }
    val permissions =
        rememberLauncherForActivityResult(RequestMultiplePermissions()) { results ->
            if (results.values.any { it }) request()
            else store.notice = "Location is off. You can still enter a place manually."
        }
    if (searching) LinearProgressIndicator(Modifier.fillMaxWidth())
    if (explain)
        AlertDialog(
            onDismissRequest = { explain = false },
            title = { Text("Find nearby places?") },
            text = {
                Text(
                    "PEEVUE uses your location to sort nearby places and suggest a business after taking a photo. Android’s address service may process your coordinates. You can also search or enter the address yourself."
                )
            },
            confirmButton = {
                TextButton({
                    explain = false
                    permissions.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                            Manifest.permission.ACCESS_FINE_LOCATION,
                        )
                    )
                }) {
                    Text("Continue")
                }
            },
            dismissButton = { TextButton({ explain = false }) { Text("Skip") } },
        )
    return {
        if (
            ctx.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
        )
            request()
        else explain = true
    }
}

@Suppress("DEPRECATION")
suspend fun nearby(ctx: Context, store: Store, pos: Location): List<Place> {
    val local =
        store.feed.rows("venues").mapNotNull { v ->
            val meters = distance(pos, v.optDouble("latitude"), v.optDouble("longitude"))
            if (meters > 200) null
            else Place(v.s("id"), v.s("name"), v.s("address"), v.s("type"), v.s("area"), meters)
        }
    if (pos.accuracy > 200) return emptyList()
    val found =
        withContext(Dispatchers.IO) {
            runCatching { Geocoder(ctx, Locale.US).getFromLocation(pos.latitude, pos.longitude, 8) }
                .getOrNull()
                .orEmpty()
                .mapNotNull { a ->
                    val street = a.getAddressLine(0) ?: return@mapNotNull null
                    val label =
                        a.featureName.orEmpty().takeIf {
                            it.any(Char::isLetter) &&
                                it != a.thoroughfare &&
                                it != a.locality &&
                                it != street
                        } ?: ""
                    val meters =
                        if (a.hasLatitude() && a.hasLongitude())
                            distance(pos, a.latitude, a.longitude)
                        else 200f
                    if (meters > 200 || street.length !in 8..250) return@mapNotNull null
                    Place(
                        "",
                        label,
                        street,
                        category(label),
                        if (distance(pos, 36.17, -115.14) > 50000) "Outside Las Vegas"
                        else "Las Vegas area",
                        meters,
                    )
                }
        }
    return (local + found)
        .distinctBy { it.name.lowercase() + it.address.lowercase() }
        .sortedWith(compareBy({ it.name.isBlank() }, { it.meters }))
        .take(10)
}
