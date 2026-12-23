package com.peevue.android

import androidx.core.content.edit
import androidx.core.graphics.createBitmap
import androidx.core.graphics.drawable.toDrawable
import androidx.core.graphics.toColorInt
import androidx.compose.ui.platform.LocalResources
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.*
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import java.io.IOException
import kotlinx.coroutines.*
import org.json.JSONObject
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker

val Pine = Color(0xff104b39)
val Lime = Color(0xffdeef86)
val Paper = Color(0xfff4f7ef)
val Muted = Color(0xff50685f)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        Configuration.getInstance().apply {
            userAgentValue = "PEEVUE Android/1.6 (https://peevue.com)"
            osmdroidBasePath = java.io.File(cacheDir, "maps")
            osmdroidTileCache = java.io.File(osmdroidBasePath, "tiles")
        }
        setContent {
            MaterialTheme(
                colorScheme =
                    lightColorScheme(
                        primary = Pine,
                        secondary = Pine,
                        background = Paper,
                        surface = Color.White,
                        onSurface = Pine,
                        onBackground = Pine,
                        primaryContainer = Lime, secondaryContainer = Lime, onSecondaryContainer = Pine,
                    )
            ) {
                App(viewModel())
            }
        }
    }
}

fun Context.open(url: String) {
    try {
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    } catch (_: android.content.ActivityNotFoundException) {
        android.widget.Toast.makeText(
                this,
                "No app can open this link.",
                android.widget.Toast.LENGTH_SHORT,
            )
            .show()
    }
}

@Composable
fun Picture(model: Any, desc: String, modifier: Modifier) {
    val source = if (model is String && model.startsWith("/")) SITE + model else model
    AsyncImage(
        source,
        desc,
        modifier.clip(RoundedCornerShape(14.dp)).background(Paper),
        contentScale = ContentScale.Crop,
        error = painterResource(R.drawable.seat),
    )
}

@Composable
fun Heading(text: String) {
    Text(text, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = Pine)
}

@Composable
fun Hint(text: String) {
    Text(text, fontSize = 14.sp, color = Muted, lineHeight = 19.sp)
}

@Composable
fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(20.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

@Composable
fun Page(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        content = content,
    )
}

@Composable
fun Field(label: String, text: String, lines: Int = 1, update: (String) -> Unit) {
    OutlinedTextField(
        text,
        update,
        Modifier.fillMaxWidth(),
        label = { Text(label) },
        singleLine = lines == 1,
        maxLines = lines,
        shape = RoundedCornerShape(14.dp),
    )
}

@Composable
fun Action(label: String, enabled: Boolean = true, action: () -> Unit) {
    Button(action, Modifier.fillMaxWidth().heightIn(min = 48.dp), enabled = enabled) {
        Text(label, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun Check(label: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable { onChange(!value) },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(value, onChange)
        Text(label, fontSize = 15.sp)
    }
}

@Composable
fun Choice(label: String, selected: String, items: List<String>, choose: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(
            { open = true },
            Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text("$label · $selected", Modifier.weight(1f))
            Icon(Icons.Default.ArrowDropDown, null)
        }
        DropdownMenu(open, { open = false }, Modifier.heightIn(max = 340.dp)) {
            items.forEach { value ->
                DropdownMenuItem(
                    { Text(value) },
                    {
                        choose(value)
                        open = false
                    },
                )
            }
        }
    }
}

@Composable
fun App(store: Store) {
    val draftContext=LocalContext.current
    var route by rememberSaveable { mutableStateOf("Explore") }
    var origin by rememberSaveable { mutableStateOf("Explore") }
    var id by rememberSaveable { mutableStateOf("") }
    var guestReceipt by remember { mutableStateOf(false) }
    var discard by rememberSaveable { mutableStateOf(false) }
    val owner = LocalLifecycleOwner.current
    val snack = remember { SnackbarHostState() }
    val venue = store.feed.rows("venues").find { it.s("id") == id }
    fun navigate(next: String) {
        route = next
    }
    fun back() {
        if (store.busy) return
        route =
            when (route) {
                "Review" -> {
                    discard = true
                    return
                }
                "Admin",
                "My reviews",
                "Messages",
                "Profile" -> "Account"
                else -> "Explore"
            }
    }
    fun compose(v: JSONObject?, camera: Boolean) {
        store.draft = Draft(v, camera, store.profileName)
        origin = route
        route = "Review"
    }
    BackHandler(route != "Explore") { back() }
    LaunchedEffect(store.notice) {
        val msg = store.notice ?: return@LaunchedEffect
        snack.showSnackbar(msg)
        if (store.notice == msg) store.notice = null
    }
    LaunchedEffect(owner, store.user) {
        if (store.user != null)
            owner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (isActive) {
                    try {
                        store.refreshMail()
                    } catch (_: IOException) {}
                    delay(30000)
                }
            }
    }
    if (guestReceipt) {
        val context = LocalContext.current
        AlertDialog(
            onDismissRequest = { guestReceipt = false },
            title = { Text("Review received") },
            text = { Text("Your guest review is awaiting approval. Create an account to manage future reviews. This review will stay separate.") },
            confirmButton = { TextButton({ guestReceipt = false }) { Text("Done") } },
            dismissButton = { TextButton({ guestReceipt = false; context.open("$SITE/account?mode=signup") }) { Text("Create account") } }
        )
    }
    if (discard)
        AlertDialog(
            onDismissRequest = { discard = false },
            title = { Text("Discard this review?") },
            text = { Text("The photos and text in your draft will be lost.") },
            confirmButton = {
                TextButton({
                    if(store.draft?.autosave==true) draftFile(draftContext,store.user).delete()
                    store.draft = null
                    discard = false
                    route = origin
                }) {
                    Text("Discard")
                }
            },
            dismissButton = { Column {
              TextButton({ discard = false }) { Text("Keep editing") }
              if(store.draft?.autosave==true) TextButton({
                runCatching { store.draft?.persist(draftFile(draftContext,store.user)) }
                  .onSuccess {store.draft=null;discard=false;route=origin}
                  .onFailure {store.notice="Could not save draft."}
              }) { Text("Save for later") }
            } },
        )
    var favorites by rememberSaveable { mutableStateOf(false) }
    var tabChange by remember { mutableIntStateOf(0) }
    Scaffold(
        modifier = Modifier.imePadding(),
        snackbarHost = { SnackbarHost(snack) },
        topBar = {
            Column(Modifier.statusBarsPadding()) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (route == "Explore") {
                        Image(painterResource(R.drawable.seat), null, Modifier.size(38.dp))
                        Text(
                            "peevue.",
                            fontSize = 29.sp,
                            letterSpacing = (-1).sp,
                            fontWeight = FontWeight.Black,
                        )
                        Spacer(Modifier.weight(1f))
            var guide by remember { mutableStateOf(false) }
            Box {
                TextButton({ guide = true }) { Text("Trip guides ▾") }
                DropdownMenu(expanded = guide, onDismissRequest = { guide = false }) {
                    listOf("north" to "I-15 North · LA to Las Vegas",
                        "south" to "I-15 South · Las Vegas to LA",
                        "vegas" to "Las Vegas Valley").forEach { (route, label) ->
                        DropdownMenuItem(text = { Text(label) }, onClick = {
                            guide = false
                            draftContext.open("$SITE/?trip=$route")
                        })
                    }
                }
            }
                    } else {
                        IconButton({ back() }) { Icon(Icons.Default.ArrowBack, "Back") }
                        Heading(route)
                    }
                }
                if (store.busy || store.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
            }
        },
        bottomBar = {
            if (route == "Explore") NavigationBar(containerColor = Color.White) {
                NavigationBarItem(!favorites, { favorites=false; tabChange++ },
                    icon={Icon(Icons.Default.LocationOn,null)}, label={ Text("Explore") })
                NavigationBarItem(favorites, { favorites=true; tabChange++ },
                    icon={Icon(Icons.Default.Favorite,null)}, label={ Text("Saved") })
                if(store.feed.optBoolean("contributionsEnabled"))
                    NavigationBarItem(false, { compose(null,false) },
                        icon={Icon(Icons.Default.AddCircle,null)}, label={ Text("Review") })
                NavigationBarItem(false, { route="Account" }, icon={
                    BadgedBox(badge={if(store.unread.isNotEmpty()) Badge {Text(store.unread.size.toString())}}) {
                        Icon(Icons.Default.AccountCircle,"Account and messages")
                    }
                }, label={Text("Profile")})
            }
        },
    ) { insets ->
        Box(Modifier.padding(insets).fillMaxSize()) {
            when (route) {
                "Explore" ->
                    Explore(store,favorites,tabChange,{favorites=false}) {
                        id = it
                        route = "Place"
                    }
                "Place" ->
                    if (venue != null) Details(store, venue) { room -> compose(venue, false); store.draft?.room=room }
                    else TextButton({ back() }) { Text("Return to Explore") }
                "Review" ->
                    store.draft?.let {
                        ComposeReview(store, it) {
                            store.draft = null
                            route = "Explore"
                            if (store.user == null) guestReceipt = true
                            else store.notice = "Received. Check Account for approval updates."
                        }
                    } ?: LaunchedEffect(Unit) { route = "Explore" }
                "Account" -> AccountPage(store, ::navigate)
                else ->
                    if (store.user == null) LaunchedEffect(Unit) { route = "Account" }
                    else
                        when (route) {
                            "Admin" -> key(store.user) { Moderation(store) }
                            "My reviews" -> History(store)
                            "Profile" -> Profile(store)
                            "Messages" -> Inbox(store)
                            else -> LaunchedEffect(route) { route = "Explore" }
                        }
            }
        }
    }
}

@Composable
fun Explore(store: Store, favorites:Boolean, tabChange:Int, resetSaved:()->Unit, select: (String) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    var map by rememberSaveable { mutableStateOf(!favorites) }
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("finder", Context.MODE_PRIVATE) }
    var needs by remember { mutableStateOf(prefs.getStringSet("needs", null)?.toSet().orEmpty()) }
    var minimum by remember { mutableIntStateOf(prefs.getInt("minimum", 0)) }
    var walk by remember { mutableStateOf(prefs.getBoolean("walk",true)) }
    LaunchedEffect(needs,minimum,walk) {
        prefs.edit {
            putStringSet("needs",needs)
            putInt("minimum",minimum)
            putBoolean("walk",walk)
        }
    }
    var urgent by remember { mutableStateOf(false) }
    var filters by remember { mutableStateOf(false) }
    LaunchedEffect(urgent) {
        while(urgent) { delay(60000); store.reload() }
    }
    val pos = store.position
    fun meters(v: JSONObject) =
        pos?.let { distance(it, v.optDouble("latitude"), v.optDouble("longitude")) }
            ?: Float.MAX_VALUE
    val matches =
        store.feed
            .rows("venues")
            .filter { v ->
                (!favorites || v.s("id") in store.saved) &&
                    v.matchingRoom(needs,minimum,urgent) != null &&
                    (!urgent || (pos != null && meters(v).isFinite() && meters(v) < Float.MAX_VALUE && v.allowsFinder(needs))) &&
                    (v.optJSONObject("facility")?.let { it.s("description").contains(query.trim(),true) || it.s("city").contains(query.trim(),true) } == true || listOf("name", "address", "area", "type").any {
                        v.s(it).contains(query.trim(), true)
                    })
            }
            .sortedWith(compareBy<JSONObject> { meters(it) }.thenByDescending { it.optDouble("score") })
    val venues = if(urgent) matches.take(3) else matches
    Column(Modifier.padding(horizontal = 15.dp)) {
        val locate =
            locationAction(store) {
                store.position = it
                map = false
            }
        val find = locationAction(store) { fix ->
            if (fix.accuracy > 1000) store.notice = "Location too approximate. Search by address."
            else {
                store.position = fix
                urgent = true
                resetSaved()
                query = ""
                map = false
                store.reload()
            }
        }
        LaunchedEffect(tabChange) {
            if(tabChange>0){urgent=false;map=!favorites;query=""}
        }
        if(!urgent) {
            Row(verticalAlignment=Alignment.CenterVertically) {
                OutlinedTextField(query,{query=it},Modifier.weight(1f),singleLine=true,
                    shape=RoundedCornerShape(24.dp),placeholder={Text("Search places")},
                    leadingIcon={Icon(Icons.Default.Search,null)},
                    trailingIcon={IconButton({filters=true}){Icon(Icons.Default.Settings,"Filters")}})
                IconButton({map=!map}){Text(if(map)"List" else "Map")}
            }
            Spacer(Modifier.height(8.dp))
            Button({store.position=null;find()}, Modifier.fillMaxWidth().heightIn(min=52.dp),
                colors=ButtonDefaults.buttonColors(containerColor=Pine,contentColor=Color.White)){
                Icon(Icons.Default.LocationOn,null,tint=Lime)
                Text("I Need to Go!",fontSize=19.sp,fontWeight=FontWeight.Bold)
            }
        } else Row(verticalAlignment=Alignment.CenterVertically){
            Text("Closest matches",Modifier.weight(1f),fontWeight=FontWeight.Bold)
            TextButton({filters=true}){Text("Filters")}
            IconButton({urgent=false;map=true}) {Icon(Icons.Default.Close,"Exit")}
        }
        if (urgent) {
            Row(verticalAlignment=Alignment.CenterVertically) {
                FilterChip(walk, {walk=true}, { Text("Walk") })
                FilterChip(!walk, {walk=false}, { Text("Drive") })
                Hint("Straight-line miles · Time in Maps")
            }
            if(store.feed.optBoolean("webRouteTimes")) {
                TextButton({
                    val filters=Uri.encode(needs.sorted().joinToString(","))
                    val mode=if(walk) "walking" else "driving"
                    ctx.open("$SITE/#compare=$mode&needs=$filters&minimum=$minimum")
                }) { Text("Compare route times on peevue.com ↗") }
                Hint("The browser asks separately for location. Choose whether to share it with Apple Maps.")
            }
        }

        if(filters) AlertDialog(onDismissRequest={filters=false},title={Text("Restroom requirements")},text={
            Column(Modifier.verticalScroll(rememberScrollState())) {
                listOf("Open now","Public access","Free","No purchase","Accessible","Changing table","Family","All-gender","No code").forEach { need ->
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Checkbox(need in needs,{needs=if(it) needs+need else needs-need})
                        Text(need)
                    }
                }
                Choice("Minimum rating",minimum.toString(),listOf("0","2","3","4","5")){minimum=it.toInt()}
                TextButton({ctx.open("$SITE/account")}) {Text("Badges and city leaders")}
            }
        },confirmButton={TextButton({filters=false}){Text("Apply")}},dismissButton={TextButton({needs=emptySet();minimum=0;urgent=false}){Text("Reset")}})
        if(!map && !urgent) Row(verticalAlignment=Alignment.CenterVertically){
            Text(if(favorites)"Saved" else "Explore",Modifier.weight(1f),fontWeight=FontWeight.Bold)
            TextButton({ if(pos==null) locate() else store.position=null }){Text(if(pos==null)"Near me" else "Clear location")}
            IconButton({store.reload()}){Icon(Icons.Default.Refresh,"Refresh")}
        }
        if (store.loadFailed)
            TextButton({ store.reload() }) { Text("Couldn’t refresh. Tap to retry.") }
        Spacer(Modifier.height(10.dp))
        val suggest = urgent && pos != null && !favorites && query.isBlank() && !store.loading &&
            needsMapSearch(matches.firstOrNull()?.let { meters(it) })
        if (map && venues.isNotEmpty()) {
            if (suggest) NearbySearch(ctx)
            MapPanel(venues, store, select)
        } else
            LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (suggest) item { NearbySearch(ctx) }
                if (venues.isEmpty() && !store.loading && !suggest) item {
                    Hint(
                        if (favorites) "Save a place with the heart on its detail page."
                        else "No matching places. Try another search."
                    )
                }
                items(venues, key = { it.s("id") }) { v ->
                    val photo =
                        store.visible(v.s("id")).firstNotNullOfOrNull {
                            it.strings("photos").firstOrNull()
                        }
                    Row(
                        Modifier.fillMaxWidth()
                            .background(Color.White, RoundedCornerShape(20.dp))
                            .clickable { select(v.s("id")) }
                            .padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Picture(photo ?: R.drawable.seat, v.s("name"), Modifier.size(86.dp))
                        Column(
                            Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text(
                                v.s("area").uppercase(),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = Muted,
                            )
                            Text(v.s("name"), fontSize = 18.sp, fontWeight = FontWeight.Bold)
                            Hint(
                                v.s("access") +
                                    if (meters(v) < Float.MAX_VALUE) " · %.2f mi".format(meters(v)/1609.344)
                                    else ""
                            )
                            Hint(v.finderLabel())
                            if (urgent) {
                                v.matchingRoom(needs,minimum,true)?.let { Hint(it.s("location")+" · "+it.s("hoursLabel").ifBlank{"Restroom hours unknown"}) }
                                val mode = if(walk) "walking" else "driving"
                                TextButton({ctx.open("https://www.google.com/maps/dir/?api=1&destination="+v.s("latitude")+","+v.s("longitude")+"&travelmode="+mode)}) {
                                    Text(if(walk) "Walk · Google Maps ↗" else "Drive · Google Maps ↗")
                                }
                            }
                            Text(
                                "★ " +
                                    String.format(
                                        java.util.Locale.US,
                                        "%.1f",
                                        v.optDouble("score"),
                                    ) +
                                    "  ·  " +
                                    v.s("count") +
                                    " reviews",
                                Modifier.background(Lime, CircleShape)
                                    .padding(horizontal = 10.dp, vertical = 3.dp),
                                fontSize = 13.sp,
                            )
                        }
                    }
                }
            }
    }
}

@Composable
private fun NearbySearch(ctx: Context) {
    Column {
        Text("No reviewed match within 5 miles", fontWeight = FontWeight.Bold)
        Hint("Unverified suggestions use Google Maps location settings. Check access, hours and your requirements.")
        TextButton({ ctx.open("https://www.google.com/maps/search/?api=1&query=public+restrooms+near+me") }) {
            Text("Search for restrooms in Google Maps ↗")
        }
    }
}

internal fun needsMapSearch(nearestMeters: Float?): Boolean =
    nearestMeters == null || nearestMeters !in 0f..8046.72f

internal fun JSONObject.matchingRoom(needs:Set<String>, minimum:Int, urgent:Boolean) =
    rows("bathrooms").firstOrNull { room ->
        (!urgent || !room.optBoolean("closed")) && room.optDouble("score",optDouble("score"))>=minimum &&
            (if(room.has("features")) room.strings("features") else strings("features")).containsAll(needs)
    }

internal fun JSONObject.allowsFinder(needs: Set<String>): Boolean {
    val status = optJSONObject("finder")
    return optJSONObject("facility")?.optBoolean("closed") != true &&
        status?.s("kind") != "closed" && status?.strings("avoid").orEmpty().none { it in needs }
}

private fun JSONObject.finderLabel(): String =
    optJSONObject("finder")?.s("label") ?: if(optJSONObject("facility")?.optBoolean("closed")==true) "Closed" else "Availability unverified"

@Composable
fun MapPanel(venues: List<JSONObject>, store: Store, select: (String) -> Unit) {
    val ctx = LocalContext.current
    val resources = LocalResources.current
    val located =
        venues.filter {
            it.optDouble("latitude").isFinite() && it.optDouble("longitude").isFinite()
        }
    if (located.isEmpty()) {
        Hint("These places have no map coordinates.")
        return
    }
    val view = remember {
        MapView(ctx).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
        }
    }
    DisposableEffect(view) {
        view.onResume()
        onDispose {
            view.onPause()
            view.onDetach()
        }
    }
    var preview by remember { mutableStateOf("") }
    LaunchedEffect(located) {
        view.overlays.clear()
        val points =
            located.map { v ->
                val point = GeoPoint(v.getDouble("latitude"), v.getDouble("longitude"))
                view.overlays.add(
                    Marker(view).apply {
                        position = point
                        title = v.s("name")+" · "+v.finderLabel()
                        val (symbol,color) = when(v.optJSONObject("finder")?.s("kind")){
                            "closed" -> "×" to "#aa2934"
                            "available" -> "✓" to "#0b674a"
                            "restricted" -> "!" to "#915300"
                            else -> "?" to "#4b5960"
                        }
                        val bitmap = createBitmap(96,96)
                        val canvas = android.graphics.Canvas(bitmap)
                        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
                        paint.color = android.graphics.Color.WHITE
                        canvas.drawCircle(48f,48f,47f,paint)
                        paint.color = color.toColorInt()
                        canvas.drawCircle(48f,48f,42f,paint)
                        paint.color = android.graphics.Color.WHITE
                        paint.textSize = 33f
                        paint.textAlign = android.graphics.Paint.Align.CENTER
                        canvas.drawText(if(symbol=="×" || symbol=="!") symbol else "%.1f".format(v.optDouble("score")),48f,60f,paint)
                        icon = bitmap.toDrawable(resources)
                        setAnchor(0.5f,0.5f)
                        setOnMarkerClickListener { _, _ ->
                            preview = v.s("id")
                            true
                        }
                    }
                )
                point
            }
        view.post {
            if (points.size == 1) {
                view.controller.setZoom(17.0)
                view.controller.setCenter(points.first())
            } else
                view.zoomToBoundingBox(
                    org.osmdroid.util.BoundingBox.fromGeoPoints(points),
                    false,
                    64,
                )
            view.invalidate()
        }
    }
    Column {
        AndroidView({ view }, Modifier.weight(1f).fillMaxWidth().clipToBounds())
        TextButton({ctx.open("https://www.openstreetmap.org/copyright")},Modifier.height(34.dp)){
            Text("© OpenStreetMap contributors",fontSize=11.sp)
        }
        val v = located.find { it.s("id")==preview } ?: located.first()
        val id = v.s("id")
        Row(Modifier.fillMaxWidth().clickable { select(id) }.padding(6.dp),verticalAlignment=Alignment.CenterVertically){
            val cover=store.visible(id).firstNotNullOfOrNull { it.strings("photos").firstOrNull() }
            Picture(cover ?: R.drawable.seat,v.s("name"),Modifier.size(66.dp).clip(RoundedCornerShape(12.dp)))
            Column(Modifier.weight(1f).padding(start=10.dp)){
                Text(v.s("name")+"  ★ %.1f".format(v.optDouble("score")),fontWeight=FontWeight.Bold,maxLines=2)
                Text(v.finderLabel()+" · "+v.s("access"),fontSize=13.sp,maxLines=2)
            }
            IconButton({store.toggle(id)}){Icon(Icons.Default.Favorite,"Save place",tint=if(id in store.saved) Pine else Color.Gray)}
        }
        Button({ctx.open("https://www.google.com/maps/dir/?api=1&destination="+v.s("latitude")+","+v.s("longitude"))},
            Modifier.fillMaxWidth(),colors=ButtonDefaults.buttonColors(containerColor=Lime,contentColor=Pine)){
            Text("Get directions",fontWeight=FontWeight.Bold)
        }
    }
}

@Composable
fun Details(store: Store, v: JSONObject, review: (String) -> Unit) {
    var chosen by remember(v.s("id")) { mutableStateOf("") }
    val labels=roomLabels(v.rows("bathrooms"))
    val selected=labels.entries.find { it.value.s("id")==chosen }
    val visible=store.visible(v.s("id")).filter { chosen.isEmpty() || it.s("bathroomId")==chosen }
    val ctx = LocalContext.current
    val id = v.s("id")
    var sort by remember { mutableStateOf("Newest") }
    Page {
        Heading(v.s("name"))
        Hint(v.s("type") + " · " + v.s("access"))
        Text(v.s("address"))
        v.optJSONObject("facility")?.let { Text(it.s("description")); if(it.optBoolean("closed")) Text("Reported closed") }
        Hint(v.s("hoursLabel").ifBlank { "Hours unknown" })
        Hint(v.strings("features").joinToString(" · ") + " · Last visit " + v.s("lastVisit"))
        if(v.s("cleaned").isNotBlank()) Hint("Manager reported cleaning " + v.s("cleaned"))
        TextButton({ctx.open("$SITE/?place=$id")}) {Text("Update details or claim facility")}
        TextButton({ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type="text/plain";putExtra(Intent.EXTRA_TEXT,"$SITE/bathrooms/$id") },"Share facility"))}) {Text("Share")}
        store.position?.let { origin ->
            val miles=distance(origin,v.optDouble("latitude"),v.optDouble("longitude"))/1609.344
            if(miles.isFinite() && miles<15000) {
                Hint("Straight-line %.2f mi · Check travel time in Maps".format(miles))
                Row {
                    listOf("walking","driving").forEach { mode ->
                        TextButton({ctx.open("https://www.google.com/maps/dir/?api=1&destination="+v.s("latitude")+","+v.s("longitude")+"&travelmode="+mode)}) {
                            Text(if (mode=="walking") "Walk ↗" else "Drive ↗")
                        }
                    }
                }
            }
        }
        Row {
            TextButton({ store.toggle(id) }) {
                Text(if (id in store.saved) "♥ Saved" else "♡ Save")
            }
            TextButton({
                ctx.open(
                    "https://www.google.com/maps/dir/?api=1&destination=" +
                        Uri.encode(v.s("address"))
                )
            }) {
                Text("Directions")
            }
            TextButton({ ctx.open("$SITE/bathrooms/$id") }) { Text("Website") }
        }
        if (store.feed.optBoolean("contributionsEnabled"))
            Action(if(chosen.isEmpty()) "Review this place" else "Review this restroom", action = {review(chosen)})
        Choice("Restroom",selected?.key ?: "All restrooms",listOf("All restrooms")+labels.keys) { chosen=labels[it]?.s("id").orEmpty() }
        selected?.value?.let { room ->
            room.optJSONObject("summary")?.let { info ->
                Panel {
                    Text(room.s("hoursLabel"))
                    Hint("Last visit · "+info.s("lastVisit"))
                    if(info.strings("lines").none { it.startsWith("Last cleaned") }) Hint("Last cleaning unknown")
                    Text(info.strings("ratings").joinToString(" • "))
                    info.strings("lines").forEach { Text(it) }
                    visible.flatMap { r -> r.strings("photos").zip(r.strings("photoGroups")) }
                        .groupBy { it.second }.forEach { (label,photos) ->
                            var show by remember(chosen,label) { mutableStateOf(false) }
                            TextButton({ show = !show }) { Text(label+" ("+photos.size+")") }
                            if(show) photos.forEach { Picture(it.first,label,Modifier.fillMaxWidth().height(235.dp)) }
                        }
                }
            }
        }
        Choice("Review order",sort,listOf("Newest","Highest","Lowest")){sort=it}
        visible.sortedByDescending { when(sort) { "Highest" -> it.optInt("rating"); "Lowest" -> -it.optInt("rating"); else -> it.s("visited").replace("-","").toIntOrNull() ?: 0 } }.forEach { r ->
            Panel {
                Text(r.s("name") + "  ·  ★ " + r.s("rating") + "/5", fontWeight = FontWeight.Bold)
                Hint(
                    r.s("visited") +
                        "   " +
                        v.rows("bathrooms")
                            .find { it.s("id") == r.s("bathroomId") }
                            ?.s("location")
                            .orEmpty()
                )
                Text(r.s("body"))
                r.strings("observations").forEach { Hint(it) }
                if(r.s("response").isNotBlank()) Hint("Facility manager · "+r.s("response"))
                r.strings("photos").forEach {
                    Picture(it, "Review photo", Modifier.fillMaxWidth().height(235.dp))
                }
                Row {
                    TextButton({ store.local("hidden", store.hidden + r.s("id")) }) { Text("Hide") }
                    if (r.s("profileId").isNotBlank())
                        TextButton({ store.local("muted", store.muted + r.s("profileId")) }) {
                            Text("Hide author")
                        }
                }
                ReportContent(store, "review", r.s("id"))
            }
        }
    }
}
