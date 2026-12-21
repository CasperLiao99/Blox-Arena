The game's maps folder (game\maps).

A map exported from the Map Studio (File > Export to the game's folder) is saved here as <id>.json.
One with the id of one of the game's own maps (lobby, range, arena, docks, plaza, courtyard, foundry)
replaces that map in the game; any other id is a new map of the game's.

server.js reads this folder when it starts (and again when a file here changes), so:
  - played on this computer (Play Online.bat): the game has it at once (refresh the page);
  - online: after Publish.bat puts it on the server.

Take a file out of here to have the game's own map back.
