// Sample shelf. Every book and author here is made up.
const COLORS = ['#F1EFF6', '#7A5BD0', '#CFCADB', '#5A5568', '#B69CFF', '#8F8A9E'];
const DARK = ['#7A5BD0', '#5A5568'];
const AUTHORS = ['Karl Winterfeld', 'Ada Lindqvist', 'Jon Marek', 'Ruth Calloway', 'Pia Sommer', 'Emil Hartwig', 'Clara Osei', 'Viktor Lang'];

// [title, page count (null = unknown), height in shelf pixels, color, how it is placed]
// Without a placement a book stands right next to the one before it.
// a = angle in degrees (90 lies on its back with a readable title), x = place on the board
const START = [
  [
    ['Moss', 96, 118, 0], ['The Tin Compass', 512, 140, 1], ['Winter Letters', 336, 151, 2], ['Seven Bridges', 248, 132, 3], ['Low Tide', 164, 124, 4],
    ['North of Here', 388, 146, 5], ['Salt and Copper', 224, 136, 0], ['An Hour in May', 208, 130, 1, { a: -13 }],
    ['The Long Platform', 352, 150, 4, { x: 560, a: 90 }], ['Glass Weather', 272, 138, 2, { x: 556, a: 90 }], ['Small Rooms', 128, 122, 1, { x: 566, a: 90 }],
    ['The Cartographer', 640, 152, 3, { x: 900 }], ['Night Ferry', null, 134, 4], ['Borrowed Coats', 304, 143, 0, { got: 'jonas' }],
  ],
  [
    ['The Lantern Year', 368, 148, 4], ['Dust and Honey', 176, 127, 0], ['Half a Mountain', 720, 150, 5], ['The Blue Ledger', 256, 139, 1], ['Quarter Past Snow', 320, 145, 2, { lent: 'mira' }],
    ['Kites', 80, 116, 3, { a: -9 }],
    ['Postcards to No One', 216, 141, 1, { x: 470 }],
    ['A House of Doors', 544, 149, 0, { x: 660 }], ['The Last Tram', 144, 126, 4], ['Figs in October', 296, 144, 3], ['The Understudy', null, 137, 2], ['Marble', 112, 120, 1],
    ['Open Water', 416, 147, 5], ['Stairs', 72, 119, 4],
  ],
  [
    ['Every Other Tuesday', 448, 152, 2, { x: 120, a: 90 }], ['The Deep Drawer', 312, 145, 1, { x: 122, a: 90 }],
    ['Milk Teeth', 136, 125, 4, { x: 214 }], ['The Second Violin', 400, 149, 0], ['The Map Room', 232, 133, 3], ['Tomorrow, Probably', 576, 146, 4], ['Cinder Lane', 192, 129, 5], ['Paper Boats', 104, 121, 1, { a: -11 }],
    ['The Night Baker', 480, 151, 1, { x: 830 }], ['A Short Winter', 160, 136, 2], ['The Beekeeper’s Son', 432, 148, 4], ['The Clockmaker’s Garden', 328, 142, 3], ['The Quiet Harbor', 240, 131, 0],
  ],
];
// Books the plus button adds: title and page count. Their height is random.
const NEW = [['Orchard Street', 384], ['Paper Moons', 120], ['Rain, a Field Guide', 832], ['The Winter Clock', null], ['Cold Harbor Light', 288], ['Map of Small Things', 88], ['The Orchard Thief', 528], ['A Quiet Engine', 200]];
// What is inside a few of the books. All others have no comment, quotes or notes yet.
const DETAILS = {
  'The Quiet Harbor': { read: 3, stars: 5, excerpt: true,
      summary: 'When the ferry line closes, the island town of Varn has one winter left before most of its people move away. Harbor clerk Jette Marlow is asked to write down what each family wants to be remembered for.\n\nThe list starts with recipes and boat names. Then an old woman hands her a letter that was never sent, and Jette finds out why the lighthouse went dark for a single night forty years ago.\n\nA quiet novel about leaving, staying, and the things people only say when the last boat is already waiting.',
      comment: 'I come back to this one every winter. The last chapter still gets me.',
      quotes: [
        { by: 'elias', page: 12, text: 'The sea keeps no diary, so we have to.', likes: ['mira', 'leni', 'theo'] },
        { by: 'jonas', page: 48, text: 'She packed as if leaving were a kind of housework, one drawer at a time.', likes: ['elias', 'sofia'] },
        { by: 'elias', page: 97, text: 'There are harbors you only recognize from the water, when it is already too late to turn the boat around.', likes: [] },
        { by: 'jonas', page: 133, text: 'Nobody in town locked their doors. They locked their stories instead.', likes: ['mira'] },
        { by: 'elias', page: 164, text: 'He had the patience of a lighthouse and about as many visitors.', likes: ['jonas', 'mira', 'sofia', 'theo'] },
        { by: 'elias', page: 201, text: 'If you want to know how deep something is, throw a small question in and listen.', likes: ['leni'] },
      ],
      notes: [
        { page: 23, text: 'The letter from the aunt is mentioned here for the first time. Compare with page 180.' },
        { page: 110, text: 'Lend this to Mira when she is done with her exams.' },
      ] },
  'The Long Platform': { read: 1, stars: 4, comment: 'Good company on long train rides.', quotes: [
    { by: 'elias', page: 17, text: 'Every station is somebody’s last one.', likes: ['mira', 'theo'] },
    { by: 'jonas', page: 88, text: 'We waited so long that the waiting became the journey.', likes: [] }] },
  'An Hour in May': { read: 2, stars: 4, comment: 'Short, warm and a little sad.' },
  'Every Other Tuesday': { read: 1, stars: 3, comment: 'Funny in the first half.' },
};
