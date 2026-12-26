# To-Do

## Design

- Further normalize "rights"
- Introduce controlled vocabularies
  - Primary
    - I want the "country" field to be a controlled vocabulary based upon the current range. Admin users may "manage..." to perform CRUD on its terms.
    - I want the "region" field to be a "compute" field derived from the "country" field. ("South Asia", "East Asia", "Southeast Asia", "Central Asia", "North America") (within json, region must become an array of strings to accommodate entries with multiple regions)
  - Secondary
    - I want the "type" field to be a controlled vocabulary. Admin users may "manage..." to perform CRUD on its terms.
    - I want "region" to be a controlled vocabulary: "South Asia", "East Asia", "Southeast Asia", "Central Asia", "North America". Admin users may "manage..." to perform CRUD on its terms.
    - I want "discipline" to be a controlled vocabulary: "Religion," "Economics," "Political Science," "Art History," "History," "Language". Admin users may "manage..." to perform CRUD on its terms.
- Enable audio uploads
- Automate .opus filetype conversion: [plan](/opus-audio-plan.md)
- Make CMS "type" a "compute" field based upon uploaded filetype
- Complete consolidation of entries with multiple views
- Update data folder from master json file

## Build

- Netlify Host

## Editorial work

- Process AAPI resources
- Introduce "archives"
