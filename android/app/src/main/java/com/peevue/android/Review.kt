package com.peevue.android

import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.time.*
import java.util.UUID
import org.json.*

val areas =
    listOf(
        "The Strip",
        "Chinatown / Spring Mountain Corridor",
        "Arts District",
        "Downtown",
        "Summerlin",
        "Henderson",
        "North Las Vegas",
        "Las Vegas area",
        "Outside Las Vegas",
    )

data class Place(
    val id: String,
    val name: String,
    val address: String,
    val type: String,
    val area: String,
    val meters: Float,
)

fun category(label: String) =
    when {
        Regex("library", RegexOption.IGNORE_CASE).containsMatchIn(label) -> "Library"
        Regex("park|trailhead", RegexOption.IGNORE_CASE).containsMatchIn(label) -> "Park or trailhead"
        Regex("rest area|rest stop", RegexOption.IGNORE_CASE).containsMatchIn(label) -> "Rest area"
        Regex("coffee|café|cafe|tea bar", RegexOption.IGNORE_CASE).containsMatchIn(label) -> "Café"
        Regex(
                "restaurant|kitchen|grill|pizza|burger|taco|diner|steakhouse",
                RegexOption.IGNORE_CASE,
            )
            .containsMatchIn(label) -> "Restaurant"
        Regex("hotel|inn\\b|resort|casino", RegexOption.IGNORE_CASE).containsMatchIn(label) ->
            "Hotel & lounge"
        Regex("market|store|grocery", RegexOption.IGNORE_CASE).containsMatchIn(label) -> "Store"
        else -> "Public restroom"
    }

fun summary(stars: Int, notes: String, tags: List<String> = emptyList()): String {
    val text = (tags + notes.trim()).filter { it.isNotEmpty() }.joinToString(" · ")
    return if (text.length >= 10) text
    else listOf("Cleanliness: $stars/5", text).filter { it.isNotEmpty() }.joinToString(" · ")
}

class Draft(initial: JSONObject? = null, camera: Boolean = false, display: String = "Guest") {
    var id = UUID.randomUUID().toString()
    var receipt = UUID.randomUUID().toString()
    var startCamera by mutableStateOf(camera)
    var venue by mutableStateOf(initial?.s("id").orEmpty())
    var property by mutableStateOf("")
    var address by mutableStateOf("")
    var type by mutableStateOf("Public restroom")
    var area by mutableStateOf("Las Vegas area")
    var access by mutableStateOf("Ask staff")
    var room by mutableStateOf("")
    var location by mutableStateOf("")
    var gender by mutableStateOf("Not specified")
    var name by mutableStateOf(display)
    var facilityNote by mutableStateOf("")
    var notes by mutableStateOf("")
    var rating by mutableIntStateOf(0)
    var tags by mutableStateOf(emptyList<String>())
    var facts by mutableStateOf(emptyMap<String,String>())
    var categories by mutableStateOf(List(5){"Auto"})
    var captions by mutableStateOf(List(5){""})
    var autosave by mutableStateOf(false)
    var images by mutableStateOf(emptyList<ByteArray>())
    var consent by mutableStateOf(false)
    var options by mutableStateOf(emptyList<Place>())
    var visited by mutableStateOf(LocalDate.now(ZoneId.of("America/Los_Angeles")))
    val blank
        get() = venue.isEmpty() && property.isBlank() && address.isBlank() && !consent

    val text
        get() = (listOf(summary(rating, notes, tags)) + (if(facilityNote.isBlank()) emptyList() else listOf("Facility · "+facilityNote)) + images.indices.take(5).filter { captions[it].isNotBlank() }.map { "Photo "+(it+1)+" · "+captions[it] }).joinToString("\n")

    fun select(p: Place, automatic: Boolean = false) {
        if (automatic && !blank) return
        if (venue != p.id) room = ""
        venue = p.id
        property = p.name
        address = p.address
        if (!automatic || type == "Public restroom") type = p.type
        if (!automatic || area == "Las Vegas area") area = p.area
        consent = false
    }

    val issue
        get() =
            when {
                venue.isEmpty() &&
                    (property.trim().length !in 2..120 || address.trim().length !in 8..250) ->
                    "Enter a facility name and full address or select a place."
                venue.isEmpty() && type.trim().length !in 2..60 -> "Check the facility category."
                rating !in 1..5 -> "Select a cleanliness rating."
                room.isEmpty() && location.trim().length !in 2..120 ->
                    "Choose a bathroom or describe where it is."
                name.trim().length !in 2..50 -> "Use a display name of 2–50 characters."
                text.length > 1500 -> "Shorten your review to 1,500 characters."
                images.size > 5 -> "Keep up to five photos."
                else -> null
            }

    fun submission(): JSONObject {
        require(issue == null && consent)
        return json(
            "id" to id,
            "name" to name.trim(),
            "rating" to rating,
            "body" to text,
            "visited" to visited.toString(),
            "consent" to true,
            "roomDetails" to json("facts" to JSONObject(facts), "categories" to JSONArray(categories.take(images.size)), "emptyPhotos" to consent),
            "website" to "",
            "venueId" to venue.ifBlank { null },
            "bathroomId" to room.ifBlank { null },
            "venue" to
                if (venue.isEmpty())
                    json(
                        "name" to property.trim(),
                        "address" to address.trim(),
                        "area" to area,
                        "type" to type,
                        "access" to access,
                        "tags" to JSONArray(),
                        "latitude" to null,
                        "longitude" to null,
                        "locationSource" to "manual",
                    )
                else null,
            "bathroom" to
                if (room.isEmpty()) json("location" to location.trim(), "gender" to gender)
                else null,
        )
    }
}

@Composable
fun Rating(value: Int, update: (Int) -> Unit) {
    Heading("Cleanliness")
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for (n in 1..5) Button(
            { update(n) },
            Modifier.weight(1f),
            contentPadding = PaddingValues(0.dp),
            colors =
                ButtonDefaults.buttonColors(
                    containerColor = if (n <= value) Lime else Paper,
                    contentColor = Pine,
                ),
        ) {
            Text(n.toString())
        }
    }
    Hint(
        listOf(
            "Choose a rating",
            "Needs attention",
            "Could be cleaner",
            "Mostly clean",
            "Very clean",
            "Spotless",
        )[value]
    )
}

@Composable
fun ComposeReview(store: Store, d: Draft, done: () -> Unit) {
    val ctx = LocalContext.current
    val venues = store.feed.rows("venues")
    val v = venues.find { it.s("id") == d.venue }
    val file = draftFile(ctx, store.user)
    var saved by remember(file) { mutableStateOf(file.exists() && !d.autosave) }
    LaunchedEffect(d.autosave,d.facilityNote,d.notes,d.name,d.venue,d.property,d.address,d.type,d.access,d.area,d.room,d.gender,d.rating,d.tags,d.visited,d.location,d.images,d.captions,d.facts,d.categories) {
        if(d.autosave) {
            kotlinx.coroutines.delay(450)
            if(store.draft===d) runCatching { d.persist(file) }.onFailure { store.notice="Unable to save this draft." }
        }
    }
    val rooms = v?.rows("bathrooms").orEmpty()
    var step by remember(d) { mutableIntStateOf(1) }
    var more by remember(d) { mutableStateOf(false) }
    key(step) { Page {
        Row(verticalAlignment=Alignment.CenterVertically) {
            if(step>1) TextButton({step--}) { Text("Back") }
            Text("Step $step of 3", fontWeight=FontWeight.Bold)
        }
        LinearProgressIndicator(progress={step/3f},modifier=Modifier.fillMaxWidth())
        if(step==1) {
        if(saved) {
            TextButton({runCatching { d.restore(file);saved=false }.onFailure { store.notice="Saved draft unavailable." }}) {Text("Resume saved review")}
            TextButton({file.delete();saved=false}){Text("Delete saved draft")}
        } else {
            FilterChip(d.autosave,{d.autosave=!d.autosave;if(!d.autosave) file.delete()},{Text("Auto-save this draft on device")})
            Hint("Includes photos. Guest drafts are shared on this device. Available for up to 7 days.")
        }
        }
        val locate =
            locationAction(store) { fix ->
                val choices = nearby(ctx, store, fix)
                d.options = choices
                val best = choices.firstOrNull()
                if (best != null && fix.accuracy <= 65 && best.meters <= maxOf(35f, fix.accuracy))
                    d.select(best, true)
                if (best == null)
                    store.notice = "No close match. Select a place or enter it manually."
            }
        if(step==1) {
        Panel {
            Heading("Photos · ${d.images.size} of 5")
            Photos(
                store,
                d.images,
                onChange = { next ->
                    d.categories=List(5) { i -> next.getOrNull(i)?.let { d.categories.getOrNull(d.images.indexOf(it)) } ?: "Auto" }
                    d.captions=List(5) { i -> next.getOrNull(i)?.let { d.captions.getOrNull(d.images.indexOf(it)) }.orEmpty() }
                    d.images = next
                },
                onCapture = { if (d.blank) locate() },
                auto = d.startCamera,
                onStarted = { d.startCamera = false },
            )
            d.images.indices.forEach { i ->
                if(store.feed.has("roomForm")) Choice("Photo "+(i+1)+" group", d.categories[i],
                    listOf("Auto","Entrance","Sinks","Stalls","Accessibility","Changing station","Other")) { value ->
                    d.categories=d.categories.toMutableList().apply { set(i,value) }
                }
                Field("Caption for photo "+(i+1),d.captions[i]) { text -> d.captions=d.captions.toMutableList().apply{set(i,text)} }
            }
            Hint(
                "Empty restrooms only. Check mirrors. No people or private information. Camera can suggest a place with your permission."
            )
        }
        Action(if(d.images.isEmpty())"Continue without photos" else "Continue to place"){ step=2 }
        } else if(step==2) {
        Panel {
            Heading("Place")
            if (d.blank) TextButton(locate) { Text("Find nearby facilities") }
            if (d.options.isNotEmpty()) {
                Hint("Check the suggested place. Businesses can share an address.")
                Choice(
                    "Nearby",
                    "Choose a match",
                    d.options.map { it.name + " · " + it.address },
                ) { value ->
                    d.options
                        .firstOrNull { it.name + " · " + it.address == value }
                        ?.let { d.select(it) }
                }
            }
            val labels = venues.associateBy { it.s("name") + " · " + it.s("address") }
            Choice(
                "Property",
                v?.s("name") ?: "Add a new place",
                listOf("Add a new place") + labels.keys,
            ) { value ->
                val chosen = labels[value]
                d.select(
                    Place(
                        chosen?.s("id").orEmpty(),
                        "",
                        "",
                        "Public restroom",
                        "Las Vegas area",
                        0f,
                    )
                )
            }
            if (v != null) Text(v.s("address"))
            else {
                Field("Facility or landmark name", d.property) { d.property = it }
                Field("Street address, city and state", d.address, 3) { d.address = it }
                val typed = d.property.trim()
                val street = d.address.substringBefore(",").trim()
                val matches = venues.filter {
                    (typed.length >= 3 && it.s("name").contains(typed, ignoreCase = true)) ||
                        (street.length >= 6 && it.s("address").contains(street, ignoreCase = true))
                }.sortedByDescending { it.s("address") == d.address }.take(4)
                if (matches.isNotEmpty()) Hint("Is this your location? Check the street and suite.")
                matches.forEach { match ->
                    TextButton(onClick = {
                        d.select(Place(match.s("id"), "", "", match.s("type"), match.s("area"), 0f))
                    }) {
                        Text(match.s("name") + " · " + match.s("address") + " · " + match.optInt("count") + " reviews")
                    }
                }
                Choice("Facility type", d.type, listOf("Public restroom","Park or trailhead","Rest area","Gas station","Travel center","Office building","Casino resort","Hospital","Library","Community center","Shopping center","Grocery store","Retail store","Airport","Train or bus station","Hospital or clinic","Museum","Stadium or arena","Recreation center","Beach","Campground","Government office","University","Place of worship","Casino","Theater","Visitor center","Truck stop","Restaurant",
  "Café",
  "Hotel & lounge",
  "Condo",
  "Apartment",
  "Home",
  "School",
  "Public building",
  "Bathroom on the route to Las Vegas",
  "Other")) { d.type = it }
                Field("Category", d.type) { d.type = it }
                Choice("Area", d.area, areas) { d.area = it }
                Choice("Access", d.access, listOf("Public access", "Customers only", "Ask staff")) {
                    d.access = it
                }
            }
        }
        Panel {
            Heading("Bathroom")
            val labels = roomLabels(rooms)
            if (rooms.isNotEmpty())
                Choice(
                    "Bathroom",
                    labels.entries.find { it.value.s("id") == d.room }?.key ?: "Add a bathroom",
                    listOf("Add a bathroom") + labels.keys,
                ) {
                    d.room = labels[it]?.s("id").orEmpty()
                }
            if (d.room.isEmpty()) {
                Row(
                    Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    listOf("Lobby", "Main floor", "Near entrance", "Upstairs", "Downstairs")
                        .forEach { label ->
                            FilterChip(d.location == label, { d.location = label }, { Text(label) })
                        }
                }
                Field("Where inside?", d.location) { d.location = it }
                Choice(
                    "Type",
                    d.gender,
                    listOf("Men’s", "Women’s", "Unisex", "Family", "Not specified"),
                ) {
                    d.gender = it
                }
            }
        }
        Action("Confirm location"){step=3}
        } else {
        Panel {
            Rating(d.rating) { d.rating = it }
            listOf(
                    "Well stocked",
                    "Easy to find",
                    "No soap",
                    "Long line",
                    "No paper",
                    "Needs cleaning",
                )
                .chunked(2)
                .forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        pair.forEach { tag ->
                            FilterChip(
                                tag in d.tags,
                                { d.tags = if (tag in d.tags) d.tags - tag else d.tags + tag },
                                { Text(tag) },
                                Modifier.weight(1f),
                            )
                        }
                    }
                }
            Field("Facility description and entrance directions (optional)", d.facilityNote, 3) { d.facilityNote = it }
            Field("Optional comment", d.notes, 5) { d.notes = it }
        }
        TextButton({more=!more}){Text(if(more)"Hide optional details" else "Add optional details")}
        if(more) RoomFields(store.feed.rows("roomForm"),d)
        Panel {
            Field("Public display name", d.name) { d.name = it }
            TextButton({
                val day = d.visited
                android.app
                    .DatePickerDialog(
                        ctx,
                        { _, y, m, i -> d.visited = LocalDate.of(y, m + 1, i) },
                        day.year,
                        day.monthValue - 1,
                        day.dayOfMonth,
                    )
                    .apply {
                        datePicker.maxDate =
                            LocalDate.now(ZoneId.of("America/Los_Angeles"))
                                .atStartOfDay(ZoneId.systemDefault())
                                .toInstant()
                                .toEpochMilli()
                    }
                    .show()
            }) {
                Text("Visited · " + d.visited)
            }
            if (d.rating > 0) Text(d.text)
            Hint(
                if (store.user == null) "Guest review · You can’t edit it later."
                else "Linked to your PEEVUE account"
            )
            Check(
                "My photos show empty restrooms with no people or reflections of people. I visited this bathroom, confirmed the address and agree to publish my name, review, photos and venue after moderation.",
                d.consent,
            ) {
                d.consent = it
            }
            Rules(store)
            d.issue?.let { Hint(it) }
            Action(
                "Submit for review",
                store.accepted && d.consent && d.issue == null && !store.busy,
            ) {
                store.run {
                    val body = multipart("submission", d.submission(), d.images, d.receipt)
                    val result = store.api.call("/api/reviews", body, store.user)
                    if (
                        result.s("id") != d.id ||
                            result.s("status") !in listOf("pending", "received")
                    )
                        throw Problem("Receipt not confirmed. Retry this draft.")
                    if(d.autosave) { d.autosave=false; file.delete() }
                    done()
                }
            }
        }
    } } }
}

fun draftFile(context: android.content.Context, user:String?):java.io.File {
    val file=java.io.File(context.cacheDir,"review-"+(user?:"guest")+".json")
    if(file.exists() && file.lastModified() < System.currentTimeMillis()-604800000L) file.delete()
    return file
}
fun Draft.persist(file:java.io.File) {
    val data=json("id" to id,"receipt" to receipt,"venue" to venue,"room" to room,"property" to property,"address" to address,"area" to area,"type" to type,"access" to access,"location" to location,"gender" to gender,"name" to name,"facilityNote" to facilityNote,"notes" to notes,"visited" to visited.toString(),"rating" to rating,"tags" to JSONArray(tags),"facts" to JSONObject(facts),"categories" to JSONArray(categories),"captions" to JSONArray(captions),"images" to JSONArray(images.map { android.util.Base64.encodeToString(it,android.util.Base64.NO_WRAP) }))
    val atomic=android.util.AtomicFile(file)
    val stream=atomic.startWrite()
    try{stream.write(data.toString().toByteArray());atomic.finishWrite(stream)}catch(e:Exception){atomic.failWrite(stream);throw e}
}
fun Draft.restore(file:java.io.File) {
    val data=JSONObject(file.readText())
    id=data.s("id");receipt=data.s("receipt");venue=data.s("venue");room=data.s("room");property=data.s("property");address=data.s("address");area=data.s("area");type=data.s("type");access=data.s("access");location=data.s("location");gender=data.s("gender");name=data.s("name");facilityNote=data.s("facilityNote");notes=data.s("notes");visited=LocalDate.parse(data.s("visited"));rating=data.optInt("rating");tags=data.strings("tags")
    facts=data.optJSONObject("facts")?.let { obj -> obj.keys().asSequence().associateWith { obj.s(it) } }.orEmpty()
    categories=data.strings("categories").takeIf { it.size==5 } ?: List(5){"Auto"}
    captions=data.strings("captions");images=data.strings("images").map { android.util.Base64.decode(it,android.util.Base64.NO_WRAP) }
    consent=false;autosave=true
}

internal fun roomLabels(rooms: List<JSONObject>) = rooms.mapIndexed { index, room ->
    ("#"+(index+1)+" · "+room.s("location")+" · "+room.s("gender")) to room
}.toMap()

@Composable
private fun RoomFields(sections:List<JSONObject>, d:Draft) {
    if(sections.isEmpty()) return
    Panel {
        Heading("Optional restroom details")
        Hint("Leave unknowns blank. Never include door codes.")
        sections.forEach { section ->
            var expanded by remember(section.s("title")) { mutableStateOf(false) }
            TextButton({expanded = !expanded}) { Text((if(expanded) "− " else "+ ")+section.s("title")) }
            if(expanded) {
                if(section.s("title")=="Restroom hours") Hint("Use 24-hour local times. Enter 00:00 for both for all day. Use 135 for Mon, Wed and Fri.")
                section.rows("fields").forEach { field ->
                    val key=field.s("key")
                    if(!key.startsWith("Custom") || d.facts["Days"]=="Custom") {
                        val options=field.strings("options")
                        val value=d.facts[key].orEmpty()
                        val update:(String)->Unit = { text ->
                            d.facts=d.facts.toMutableMap().apply {
                                if(text.isBlank() || (options.isNotEmpty() && text=="Unknown")) remove(key)
                                else put(key,text.take(field.optInt("limit",120)))
                                if(key=="Days") remove("Custom days (1 Mon to 7 Sun)")
                            }
                        }
                        if(options.isEmpty()) Field(key,value) { update(it) }
                        else Choice(key,value.ifBlank{"Unknown"},listOf("Unknown")+options,update)
                    }
                }
            }
        }
    }
}
