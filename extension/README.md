# Extension for Chrome, Brave and Edge

## Install

1. Open the extensions page: `chrome://extensions`, `brave://extensions` or `edge://extensions`.
2. Turn on **Developer mode**.
3. Press **Load unpacked** and choose the folder for your browser: `chrome`, `brave` or `edge`.
   Keep that folder where it is afterwards.
4. Press the puzzle icon in the toolbar and pin **Rail Seat Helper**.
5. Follow [Set up a booking](../README.md#set-up-a-booking).

The `.zip` files are the same folders, for copying to another computer. Unzip one first, then load it.

## Connect the website

Open the Rail Seat Helper website, press this extension's icon, then **Connect this website**. The site can then start
and stop bookings and show how they go. It never sees your password. Press **Disconnect** in the same place to end it.

This is new in version **1.7.0**, which asks the browser for a little more:

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | To see whether the open page is the Rail Seat Helper website, and to link it once you agree |
| Access to a website (optional) | Asked for only when you press **Connect this website**, and only for that address |

Without a connected website, the extension books just as 1.6.0 did.

## Update

Press the round arrow on the Rail Seat Helper card on the extensions page, then reload any open railway tab.
If you loaded an older copy from a different folder, remove that card first. Having both would run two helpers at once.
Removing a card also removes its saved trips and sign-in.

## Before the opening

- Leave the browser and its railway tab open.
- In Windows **Settings > System > Notifications**, allow notifications for your browser and turn off Do not disturb.
- **Brave:** if the security check doesn't load, press the lion icon and turn Shields off for the railway site only.
