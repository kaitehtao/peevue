import Foundation
var draft = Draft()
draft.property = "Example venue"
draft.address = "123 Example Street, Las Vegas, NV"
draft.location = "Entrance"
draft.rating = 4
draft.notes = "A test payload sent only to local validation."
draft.consent = true
draft.roomFacts = ["Parking":"Paid", "Privacy":"4", "Days":"Weekdays", "Opens (HH:mm)":"22:00",
                   "Closes (HH:mm)":"03:00", "Time zone":"America/Los_Angeles"]
draft.categories = ["Entrance","Auto","Auto","Auto","Auto"]
draft.photos = [try Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]))]
for i in 0...2 {
    if i == 1 {draft.venueID = UUID().uuidString; draft.notes = ""}
    if i == 2 {draft.bathroomID = UUID().uuidString; draft.highlights = ["No soap"]}
    let req = try API.request(draft)
    print(req.value(forHTTPHeaderField:"Content-Type")!)
    print(req.httpBody!.base64EncodedString())
}
