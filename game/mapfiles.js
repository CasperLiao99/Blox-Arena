/* mapfiles.js: the maps exported from the Map Studio and saved in the game's maps folder (game/maps/<id>.json). server.js
   makes this file from that folder when the game is played online (its /game/mapfiles.js: mapFilesRead); this one, empty,
   is only what a game opened straight from the folder (file://) gets. game/mapstore.js files() puts them in */
const MAP_FILES = {};
