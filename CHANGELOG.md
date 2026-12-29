# Changelog

## 1.0.0 (29 December 2026)

First release as **RailPilot**. Before this, the project was called Rail Seat Helper.

### Added
- A website in English and বাংলা: landing page, dashboard, trip planner, seat map, booking view, passengers, history,
  notifications, settings, connection page and practice mode.
- A train graph of every train on a route.
- Extension 1.7.0 can connect to one website the person approves.
- `bdrail agent`, a local agent the website can use instead of the extension.
- Guides for deployment, architecture, security, testing and limitations.

### Changed
- New name, logo, tagline, colours and type in the website, extension, agent, simulation dashboard and app sources.
- The extension's window has a new design and order. The trip comes first, and the start button stays in view.
- Extension zips are now `RailPilot-<browser>.zip`.
- `bdrail desktop` opens `RailPilot.exe`, or `RailSeatHelper.exe` if that is what's there.

### Extension permissions
New in 1.7.0: `activeTab`, `scripting`, and optional access to the one website being connected.

### Not changed
- How seats are searched for and held. OTP and payment stay with the person.
- Internal names that saved data and installed copies depend on. They are listed in [ARCHITECTURE.md](ARCHITECTURE.md).
- The finished Android and Windows files, which are still 1.6.0 with the old name.
