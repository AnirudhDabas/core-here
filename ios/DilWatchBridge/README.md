# Connect Apple Health to the Dil Watch viewer

The iPhone app requests read-only HealthKit access. Heart rate is requested by default, and the participant can opt into respiratory rate. The companion reads samples taken after sharing starts, filters for Apple Watch source revisions, converts the quantities to counts per minute and submits timestamps and sample IDs over HTTPS. Watch measurement and Health synchronization intervals vary.

## Run on an iPhone

1. On a Mac with Xcode and XcodeGen, run `xcodegen generate` in this directory. Open `DilWatchBridge.xcodeproj`, select a development team and unique app identifier, and enable the HealthKit capability for that identifier.
2. Build and sign the app for an iPhone running iOS 16 or later with a paired Apple Watch. Confirm the Health read-purpose string and HealthKit entitlement in the built target.
3. Serve Dil from a trusted HTTPS address that the iPhone can reach. Run one backend worker for the in-memory relay. A loopback preview address belongs to the device opening it.
4. Open **Watch readings** in the browser. Choose **Start sharing session** and copy the private writer link to the participating iPhone. In the companion, paste it, check the destination host, choose measurements, and allow Health access. Keep the companion open.
5. Check for a newly collected reading on the Watch, wait for it to appear in Apple Health, and compare its measurement time, value and unit with the viewer. A successful permission prompt alone says nothing about readable samples. Also check denied permissions, foreground exit, revocation and expiry on hardware.

The writer credential travels in the link fragment, and the companion strips it before sending requests. The browser holds a separate reader credential in memory. A snapshot replaces the previous readings. Both parties can revoke a session. Leaving the iPhone app stops collection and attempts revocation. Closing the browser loses its reader credential. The server deletes sessions after 30 minutes and on restart. The relay carries no patient identifier and serves a single participating browser session. It is a development integration for optional context and has no alarm or background monitoring service.

For a screenshare, **Preview sample readings** runs entirely in the browser and labels the values as illustrative. Automated tests exercise the HTTP relay with synthetic samples. iPhone signing, HealthKit consent and delivery from a physical Watch require a separate device check.

[Apple HealthKit authorization](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data) · [HealthKit sample queries](https://developer.apple.com/documentation/healthkit/hksamplequery) · [HealthKit source revisions](https://developer.apple.com/documentation/healthkit/hksourcerevision)
