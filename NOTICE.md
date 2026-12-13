# Notice: what the license does not cover

The [LICENSE](LICENSE) (PolyForm Strict 1.0.0) covers the code, tests, configuration, break descriptions and
documentation written for Swell Check. It does not cover the third-party material below, which stays under its
own terms, and it does not grant any right to the name "Swell Check".

## Third-party code

- **Leaflet 1.9.4** (`sitegen/assets/vendor/leaflet/`): BSD 2-Clause, Copyright (c) 2010-2023 Volodymyr Agafonkin.
  The original license file sits in that folder, unchanged.

## Photos

The break photos in `sitegen/assets/img/` are not ours. Each is used under its own Creative Commons license or
public-domain dedication, with the credit it requires shown on the break's page and in the site footer. The credits
and licenses are listed in `sitegen/media.py`. Some are "share alike": that applies to the photo itself and to
versions of it, not to the rest of the site. Reusing a photo means following that photo's license, not this one.

## Data

Swell Check shows data it does not own, and none of it is licensed by this repository:

- NOAA National Data Buoy Center buoy readings, NOAA CO-OPS tides and water temperature, and the National Weather
  Service surf forecasts used to calibrate the surf estimate (US government data).
- Open-Meteo wave, wind and weather forecasts, offered by Open-Meteo for non-commercial use under its own terms.
- Scripps Institution of Oceanography CDIP MOP nearshore wave data (logged for comparison only).
- USGS map tiles shown on the map page.

Anyone who builds on this project has to follow each provider's terms. Charging money or running ads on top of
Open-Meteo's free service, in particular, is not allowed without a plan from them.
