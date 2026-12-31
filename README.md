<div align="center">

# Skycast

**Weather with a sky that matches yours, rain radar and air quality.**

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black) ![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=flat-square&logo=pwa&logoColor=white)

<img src="docs/screenshot.jpg" width="860" alt="Skycast">

</div>

A weather app where the page looks like the weather. The sky is drawn live to match the conditions and the time of day in the place you pick.

## What it does
- **The next 48 hours** on a chart you can drag along, and the days ahead.
- **Advice, not just numbers:** whether you need an umbrella, what to wear, the best hour to go outside.
- **Air quality** broken down by pollutant, with where each one comes from and what it means for your day.
- **Live rain radar** on a map.
- **Sun, moon, wind, UV, humidity, pressure and visibility.**
- **Installs like an app** and keeps working offline with the last forecast it loaded.

**No API key and no account.** Clone it and it works.

## Quick start
```bash
git clone https://github.com/jkernel2711/skycast.git
cd skycast
node server.js
```
Open http://localhost:7510.

On a Mac you can double-click **`OPEN.command`** instead. Needs Node.js. There are no packages and no build step.

## Inside
| | |
|---|---|
| `js/sky.js` | The animated sky, on a canvas |
| `js/charts.js` | Hourly, sun and moon charts, in plain SVG |
| `js/insights.js` | The rules behind the advice |
| `js/radar.js` | The rain map |
| `js/api.js` | Fetching and caching |
| `sw.js` | Offline support |

Data: [Open-Meteo](https://open-meteo.com) for weather, air quality and city search. Radar: [RainViewer](https://www.rainviewer.com). Map: Esri.
