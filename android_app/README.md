# Android app

Needs Android 8 or newer.

> The file here, `RailSeatHelper.apk`, was built before the product was renamed. It is version 1.6.0 and still shows
> the name Rail Seat Helper and the old look. A RailPilot build needs the Android SDK and the original signing key:
> run `python android_app/build_apk.py` in `bdrailway_bot`. Without that key, Android won't install it over the old app.

## Install

1. Send `RailSeatHelper.apk` to your phone and open it there.
2. Android asks to allow installing from that app. Allow it, then press **Install**.
3. Open **Rail Seat Helper** and allow notifications. Without them you won't hear that seats are held.
4. Follow [Set up a booking](../README.md#set-up-a-booking-in-the-extension-or-apps). The first time a booking is waiting, Android asks to let
   the app run in the background. Allow that too.

An older copy is updated in place.

## Use

- **Helper** is where you set up the booking. **Railway site** shows the railway page, where you enter the OTP and pay.
- The first time, the railway site asks you to agree to its terms. Read them and press **I AGREE** yourself.
- After **Get ready for opening** you can lock the phone or use other apps. The app wakes itself 10 minutes before the
  opening. Keep the phone charged and online.
- Don't force stop the app. Android then blocks its alarm until you open it again.

## If the phone stops it in the background

Some phones (Xiaomi, Oppo, Vivo, Realme, Samsung) close apps to save power. In the phone's settings for the app, set battery to **Unrestricted** and turn on **Autostart** if it is there. For an important booking, keep the
app open on the screen from 10 minutes before.
