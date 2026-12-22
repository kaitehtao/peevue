package com.peevue.android

import java.util.UUID
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test

class ReviewTest {
    @Test fun mapSearchWhenNoReviewedStopWithinFiveMiles() {
        assertTrue(needsMapSearch(null))
        assertTrue(needsMapSearch(8047f))
        assertFalse(needsMapSearch(8046.72f))
        assertFalse(needsMapSearch(0f))
    }

    @Test fun onlyOneRoomCanSatisfyAllFilters() {
        val a=json("features" to JSONArray(listOf("Accessible")), "score" to 4, "id" to "east")
        val b=json("features" to JSONArray(listOf("Family")), "score" to 5, "closed" to true)
        val venue=json("bathrooms" to JSONArray(listOf(a,b)))
        assertNull(venue.matchingRoom(setOf("Accessible","Family"),0,false))
        assertNull(venue.matchingRoom(setOf("Family"),0,true))
        assertNull(venue.matchingRoom(setOf("Accessible"),5,true))
        assertEquals("east",venue.matchingRoom(setOf("Accessible"),4,true)?.s("id"))
    }

    @Test fun detailsUseReviewPayload() {
        val draft=valid()
        draft.facts=mapOf("Parking" to "Paid")
        val details=draft.submission().getJSONObject("roomDetails")
        assertEquals("Paid",details.getJSONObject("facts").getString("Parking"))
        assertTrue(details.getBoolean("emptyPhotos"))
    }

    @Test fun finderHonorsReportConflictsAndClosures() {
        val venue = json("finder" to json("kind" to "restricted","avoid" to JSONArray(listOf("Accessible","No purchase"))))
        assertFalse(venue.allowsFinder(setOf("Accessible")))
        assertFalse(venue.allowsFinder(setOf("No purchase")))
        assertTrue(venue.allowsFinder(setOf("Family")))
        assertFalse(json("finder" to json("kind" to "closed")).allowsFinder(emptySet()))
        assertFalse(json("facility" to json("closed" to true)).allowsFinder(emptySet()))
    }

    private fun valid() =
        Draft().apply {
            property = "Cafe Example"
            address = "123 Example Street, Las Vegas, NV"
            rating = 4
            location = "Lobby"
            consent = true
        }

    @Test
    fun ratingOnlyGuest() {
        val d = valid()
        val first = d.submission()
        assertEquals("Cleanliness: 4/5", first.getString("body"))
        assertEquals("Guest", first.getString("name"))
        assertEquals(first.getString("id"), d.submission().getString("id"))
        assertNotEquals(d.id, d.receipt)
        assertTrue(first.getJSONObject("venue").isNull("latitude"))
        assertTrue(first.getJSONObject("venue").isNull("longitude"))
        assertEquals("Lobby", first.getJSONObject("bathroom").getString("location"))
    }

    @Test
    fun knownPlaceAndRoom() {
        val d = valid()
        d.venue = UUID.randomUUID().toString()
        d.room = UUID.randomUUID().toString()
        d.tags = listOf("No soap")
        assertEquals("Cleanliness: 4/5 · No soap", d.text)
        val data = d.submission()
        assertTrue(data.isNull("venue") && data.isNull("bathroom"))
        assertEquals(d.room, data.getString("bathroomId"))
    }

    @Test
    fun enforceConsentAndLimits() {
        val d = valid()
        d.consent = false
        assertThrows(IllegalArgumentException::class.java) { d.submission() }
        d.consent = true
        d.images = List(6) { byteArrayOf(1) }
        assertNotNull(d.issue)
        assertThrows(IllegalArgumentException::class.java) {
            multipart("submission", json(), d.images, d.receipt)
        }
        assertThrows(IllegalArgumentException::class.java) {
            multipart("profile", json(), listOf(ByteArray(2097153)))
        }
    }

    @Test
    fun locationDoesNotOverwriteManualSelection() {
        val d = Draft()
        val suggestion =
            Place(
                "",
                "Coffee House",
                "123 Main Street",
                category("Coffee House"),
                "Outside Las Vegas",
                12f,
            )
        d.select(suggestion, true)
        assertEquals("Café", d.type)
        d.property = "Manual place"
        d.select(suggestion, true)
        assertEquals("Manual place", d.property)
        assertFalse(d.consent)
    }

    @Test
    fun photoEditsProtectRevisionAndKeys() {
        val item =
            json(
                "updated_at" to "revision",
                "id" to "a",
                "photo_keys" to JSONArray(listOf("first", "second")),
            )
        val edit = editPayload(item, 3, "", "Example", setOf("first"))
        assertEquals("revision", edit.s("updatedAt"))
        assertEquals(listOf("first"), edit.strings("keepPhotos"))
        assertThrows(IllegalArgumentException::class.java) {
            editPayload(item, 3, "", "Example", setOf("foreign"))
        }
    }
}
