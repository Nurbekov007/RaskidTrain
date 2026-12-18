// Данные сайта. Файл можно править вручную или выгружать из редактора кнопкой «Выгрузить для друзей».
// x и y — положение точки на радаре в процентах (0–100), from — откуда бросать (необязательно).
// type: smoke | flash | molotov | he      side: T | CT | any
window.LINEUPS_DATA = {
  "maps": [
    { "id": "mirage",   "name": "Mirage",   "radar": "maps/mirage.webp" },
    { "id": "inferno",  "name": "Inferno",  "radar": "maps/inferno.png" },
    { "id": "dust2",    "name": "Dust 2",   "radar": "maps/dust2.png" },
    { "id": "nuke",     "name": "Nuke",     "radar": "maps/nuke.png" },
    { "id": "ancient",  "name": "Ancient",  "radar": "maps/ancient.png" },
    { "id": "anubis",   "name": "Anubis",   "radar": "maps/anubis.png" },
    { "id": "overpass", "name": "Overpass", "radar": "maps/overpass.png" },
    { "id": "vertigo",  "name": "Vertigo",  "radar": "maps/vertigo.png" },
    { "id": "train",    "name": "Train",    "radar": "maps/train.png" }
  ],
  "lineups": [
    {
      "id": "demo-smoke",
      "map": "mirage",
      "name": "Пример: смоук (удали меня)",
      "type": "smoke",
      "side": "T",
      "x": 58,
      "y": 44,
      "from": { "x": 38, "y": 68 },
      "video": "",
      "stand": "Здесь опиши, где встать",
      "aim": "Здесь опиши, куда навестись",
      "keys": ["Пробел", "ЛКМ"],
      "note": "Это демо-точка, координаты и текст выдуманы. Добавь свои раскидки через «Редактор»."
    },
    {
      "id": "demo-flash",
      "map": "mirage",
      "name": "Пример: флэшка (удали меня)",
      "type": "flash",
      "side": "CT",
      "x": 30,
      "y": 35,
      "video": "",
      "stand": "",
      "aim": "",
      "keys": ["ПКМ"],
      "note": "Тоже демо."
    }
  ]
};
