/** SHEA's portrait, one character per pixel. '.' is empty; the letters are colors in COACH_PALETTE. */
export const COACH_PALETTE: Record<string, string> = {
  a: '#f9d5bb', // skin light
  b: '#ebb290', // skin mid
  c: '#bb7356', // skin shadow
  d: '#85603c', // hair light
  e: '#583c25', // hair mid
  f: '#342116', // hair shadow
  g: '#4a4a56', // tank light
  h: '#2b2b34', // tank mid
  i: '#1b1b22', // tank shadow
  k: '#15121a', // ink
  p: '#e6a085', // flush
  q: '#c4695c', // lips
  r: '#7f977c', // eyes
  t: '#2c3038', // tattoo dark
  u: '#8b929c', // tattoo light
  w: '#ffffff', // white
  y: '#f5c542', // gold mid
}

export const COACH_PIXELS = [
  '....................................kdk...kfk.......................................',
  '..........................k...kkkkk.kdekkkefk.......................................',
  '.........................kdkkkdddddkkdeedddfk.......................................',
  '.........................kdeddddddeeddeeeeeek.......................................',
  '........................kkkeedddddeeeeeedeeeekkkk...................................',
  '......................kkddddddeeeeeeeeeedddddedddk..................................',
  '.....................kdddedddeeffffeeeeeeffdddeeeek.................................',
  '....................kddeedddeffeeeeeeeddddeffdddeefk................................',
  '....................kdeeeddefeeddeeeeeeeeedeefddeeek................................',
  '...................kddeeeddfeddeeeeeddeffffdeeeddeefk...............................',
  '..................kkdeeeddfedeeeffedeeddeeedeeeddedek...............kkkkkkkk........',
  '..................kkdededdfedeffeedeeffdeeedfeeefedeek.............kaaaaaaabk.......',
  '..................kdddeeefeeedeeedeefeedfeedfeeefeedefk...........kaacbbcbbcck......',
  '.................kdddeefefeeedeeeeffeeeefeeefeeeeeedeek..........kaabcbbcbbccck.....',
  '.................kdedefeedeeeffffffkefffffeefeedeeedfefk.........kabbcbbcbbccck.....',
  '.................kdedfeddeefffkfkkkbkfkkkkkeeeedeedefefk.........kabbcbbcbbccck.....',
  '................kddedfedeeffkkbkbbbbbkbbbbbkeeeededefeek.........kabbcbbcbbccck.....',
  '................kdedefedffffkfffffbbbbffffffkeeedeedeeefk........kaaaaaaabcbcck.....',
  '................kddeefedfffkffffffbbbbfffffffkeeedefdeeek........kaccccccccccck.....',
  '...............kddeefeeeffkbbbbbbbbbbbbbbbbbbkdeefdefdeefk.......kbbbbbbbbcccck.....',
  '...............keeefeeeefkbkkkkkkbbbbbckkkkkbbkeeefdeffffk........kcccccccccck......',
  '...............kffffeeeefkbwwrkrwbbabbcwrkrwbbckeeefefkkk..........kcccccccck.......',
  '................kkkkkefffkbwwrkrwbbabbcwrkrwbbckeeeefek............kkkkkkkkkck......',
  '..................kkfffkkbbbccccbbbabbcccccbbbckfffffefk...........kabbbbbbcck......',
  '...................kfkkkabbbbbbbbbbabbcbbbbbbbcckkkkkkfk...........kabbbbbbbcck.....',
  '....................kabkabppppbbbbbpppcbbbppppcckbckk.k............kabbbbbbbcck.....',
  '....................kabkabbppppbbcppppcbbppppbcckbck..............kaabbbbbbbcck.....',
  '....................kbbkabbbbbbbbbccccbbbbcbbccckcck..............kabbbbbbbbbcck....',
  '.....................kckabbbcbbbbbbbbbbbbkbbbccckck...............kabbbbbbbbbcck....',
  '......................kkkbbbbbbbbqqbqqqbkbbbccckkk................kabbbbbbbbbbck....',
  '.......................kkabbbbbbkkkkkkkkbbbbccckk.................kabbbbbbbbbbcck...',
  '.......................kfkbbbbbbbqqqqqqbbbbccckk..................ktbbbbbbbbbbttk...',
  '......................kffkabbbbbbbbbbbbbbbcccck..................kuuttttttttttuutk..',
  '......................kfkkkbbbbbbbcccccbbbccck...................ktuttuuttuutttuuk..',
  '.......................k.kakbbbbbbbbbbbbbccckck..................kttuttuuttuutttuk..',
  '.........................kakbbbbbbbbbbbbcccckbk..................kttuuttuuttuuttuuk.',
  '........................kaackcccccccccccccckcbbk.................ktuuuttuuttuutuutk.',
  '.......................kkabbckcccccccccccckcbbbkk..............kkkkkuttuuttuutuuttk.',
  '.....................kkaaabbcbkkkkkkkkkkkkccbbbbakk..........kkaaaaakkuuttuuttttttk.',
  '..........kkkkk....kkaaabbbbcbbbbbccccccccccbbbbbbakk..kkkkkkaaabbbbbbktttttttbccck.',
  '........kkaaaaakkkkaaabbbkbbccbbbbccccccccccbbkbbbbbakkaaaaaakbbbbbbbbckbbbbbbbccck.',
  '.......kaaabbbbbbkaabbbkkikbbcbbbbcccccccccbbkgkkbbbkkaabbbbbaaaaaabbbbckbbbbbbccck.',
  '......kaabbbbbbbbckbkkkgggikbbbbbbccccccccbbkgghgkkkaaabbbbbbbaaaabbbbbcckbbbbbccck.',
  '.....kaabbbbcbbcbcckgggghyhkbbbbbbcccccccbbbkgyhhhiikbbbcbbbbbbcckbbbbbbbckbbbbccck.',
  '....kaabbbbcbbcbbbckghhhhhyikbbbbbccccccbbbkgyhhhhiikbbbbcbbbbbbckbbbbbbbbkbbbbccck.',
  '...kaabbbbbcbbcbbbkgghhhhhhyhkbbbbcccccbbbkgyhhhhhhiikbbbcbbbbbbcckbcbbbbbbkbbbccck.',
  '...kabbbbbcbbcbbbbkghhhhhhhhyhkbbbbbbbbbbkgyhhhhhhhiikbbbbcbbbbbcckbbcbbbbbkkbbccck.',
  '...kabbbbbcbbcbbbbkghhhhhhhhhykkkkkkkkkkkkyhhhhhhhhiikbbbbcbbbbbccckbbcbbbbbbkbccck.',
  '..kaabbbbbcbbcbbbkgghhhhhhhhhhyyyyyyyyyyyyghhhhhhhhiiikbbbbbbbbbccckbbcbbbbbbckccck.',
  '..kabbbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbbbccckbbcbbbbbbbckcck.',
  '..kabbbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbbbccckbcbbbbbbbbcckck.',
  '..kabbbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbbcccckcbbbbbbbbbccck..',
  '..kabbbbbbbbbbbbkgghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbcccckbbbbbbbbbbccck..',
  '..kabbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbccccckbbbbbbbbbbcccck.',
  '..kabbbbbbbbbbbbkghhhhhhhhhhyyyhyhyhyyyhhyhhhhhhhhhhhiikbbbbbbcccckbbbbbbbbbbccccck.',
  '...kbbbbbbbbbbbkgghhhhhhhhhhyhhhyhyhyhhhyhyhhhhhhhhhhiiikbbbbccccckbbbbbbbbbcccccck.',
  '...kabbbbbbbbbckghhhhhhhhhhhyyyhyyyhyyhhyyyhhhhhhhhhiiiikbbcccccckbbbbbbbbbccccccck.',
  '..kkbbbbbbbbbcckghhhhhhhhhhhhhyhyhyhyhhhyhyhhhhhhhhhiiiikbccccccckbbbbbbbbcccccccck.',
  '..kakcbbbbbcccckghhhhhhhhhhhyyyhyhyhyyyhyhyhhhhhhhhhiiiikccccccckbbbbbbbccccccccck..',
  '.kaabkcccccccccckhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiiikcccccckkbbbbbbbbbcccccccck..',
  '.kabbbkccccccccckghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiiiikccccckbbbbbbbbbccccccccck...',
  '.kabbbbkcccccccckghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiiiikkkkkkbbbbbbbbcccccccccck....',
  'kaabbbbbkkccccckkghhhhhhhhhhhhhhhhhiihhhhhhhhhhhhhhiiiik..kccccccccccccccccccck.....',
  'kabbbbbbbbkkkkkckkhhhhhhhhhhhhhhhhhiihhhhhhhhhhhhhhiiik....kccccccccccccccccck......',
  'kabbbbbbbbbbbccckkghhhhhhhhhhhhhhhhiihhhhhhhhhhhhhhiiik.....kkccccccccccccckk.......',
  'kabbbbbbbbbbbccckkghhiiiiiiiiiiiiihiihiiiiiiiiiiiiiiiik.......kkccccccccckk.........',
  'kabbbbbbbbbbbccckkghhggggggggggggghiihggggggggggggiiiik.........kkkkkkkkk...........',
  'kabbbbbbbbbbbccckkghhhhhhhhhhhhhhhhiihhhhhhhhhhhhhiiiik.............................',
  'aabbbbbbbbbbbcccckkhhhhhhhhhhhhhhhhiihhhhhhhhhhhhhiiik..............................',
  'abbbbbbbbbbbbcccckkghhhhhhhhhhhhhhhiihhhhhhhhhhhhhiiik..............................',
  'abbbbbbbbbbbbcccckkghhhhhhhhhhhhhhhiihhhhhhhhhhhhiiiik..............................',
  'abbbbbbbbbbbbcccckkghhhhhhhhhhhhhhhiihhhhhhhhhhhhiiiik..............................',
  'abbbbbbbbbbbbcccckkghhhhhhhhhhhhhhhiihhhhhhhhhhhhiiiik..............................',
  'abbbbbbbbbbbbcccck.khhhhhhhiiiiiiihiihiiiiiiihhhhiiik...............................',
  'abbbbbbbbbbbbcccck.kghhhhhhhgggggghiihgggggghhhhiiiik...............................',
  'abbbbbbbbbbbbcccck.kghhhhhhhhhhhhhhiihhhhhhhhhhhiiiik...............................',
  'abbbbbbbbbbbbcccck.kghhhhhhhhhhhhhhiihhhhhhhhhhhiiiik...............................',
  'abbbbbbbbbbbbcccck..khhhhhhhhhhhhhhiihhhhhhhhhhhiiik................................',
  'abbbbbbbbbbbbcccck..kghhhhhhhhhhhhhiihhhhhhhhhhiiiik................................',
  'bbbbbbbbbbbbccccck..kghhhhhhhhhhhhhiihhhhhhhhhhiiiik................................',
  'ccccccccccccccccck..khhhhhhhhhhhhhhiihhhhhhhhhhiiiik................................',
  'ccccccccccccccccck...kiiiiiiiiiiiiiiiiiiiiiiiiiiiik.................................',
  'ccccccccccccccccck...kiiiiiiiiiiiiiiiiiiiiiiiiiiiik.................................',
  'kccccccccccccccck....kiiiiiiiiiiiiiiiiiiiiiiiiiiiik.................................',
]
