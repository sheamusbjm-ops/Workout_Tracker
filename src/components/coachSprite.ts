/** SHEA's portrait, one character per pixel. '.' is empty; the letters are colors in COACH_PALETTE. */
export const COACH_PALETTE: Record<string, string> = {
  a: '#f6c79a', // skin light
  b: '#dd9c6c', // skin mid
  c: '#a8623f', // skin shadow
  d: '#7a4b2e', // hair light
  e: '#4b2c1d', // hair mid
  f: '#2e1a14', // hair shadow
  g: '#4a4a56', // tank light
  h: '#2b2b34', // tank mid
  i: '#1b1b22', // tank shadow
  k: '#15121a', // ink
  w: '#ffffff', // white
  y: '#f5c542', // gold mid
}

export const COACH_PIXELS = [
  '...........................kkkkkkkkkkkk.........................',
  '.........................kkddddddddddddk........................',
  '.......................kkdddeeeeeeeeeeeekk......................',
  '.....................kkdddeedddeeeeeeeeeedk.....................',
  '....................kdddeeddeeeeeeddeeeeeeekk...................',
  '...................kddeeeeedeeeeedeeeeeeeeeffk..................',
  '...................kdeeeeddeeeeeeeeeeeeeeeeefk..................',
  '..................kddeeeeeeeeeeeeeeeeeeeeeeefk..................',
  '..................kdeeeeeeeeeeeefffffeeeeeeeffk.................',
  '.................kddeeffffffeffffffffffeeeeeffk.................',
  '.................kdeeeffffffffffffkkkkkeeeefffk.................',
  '.................kdeefffkkkkkkfkkkbbbbbkkeefffk.................',
  '..................keefffkbbbbbkbbbbbbbbbkdeffk..................',
  '..................kdeffkbeeeeebbbbeeeeebkeeffk..................',
  '..................kdeffkffffffbbbbffffffkefffk..................',
  '..................kdeffkbbbbbbbbbbbbbbbbkefffk..................',
  '.................kakeffkkkkkkkbbbbkkkkkkkeffkbk.................',
  '................kaakfffkwwwkkwbbbbwwkkwwkfffkbck................',
  '................kabkfffkwwkkkwbbbcwkkkwwbkkfkbck................',
  '................kabkkkkbwwkddwbbbcwkddwwbcckkbck................',
  '................kabkabbbbccccbbbbcbccccbbccckbck................',
  '................kabkabbbbbbbbbbabcbbbbbbbccckbck................',
  '................kbbkabbbbbbbbbbabcbbbbbbcccckcck................',
  '.................kckabbbbbbbbbccccbbbbbbcccckck.................',
  '..................kkabbbbbbbbbbbbbbbbbkccccckk..................',
  '....................kbbbbbkbbbbbbbbbbkbcccck....................',
  '....................kabbbbbkkkkkkkkkkbccccck....................',
  '.....................kbbbbbbwwwwwwwwkbcccck.....................',
  '.....................kabbbbbkkkkkkkkbccccck.....................',
  '....................kakbbbbbbbbbbbbcccccckbk....................',
  '...................kaakcbbbbbbccccccccccckbbk...................',
  '..................kaabbkcccccccccccccccckcbbbk..................',
  '................kkaabbbbkkcccccccccccckkcbbbbbkk................',
  '...............kaaabbbbbcckcccccccccckcccbbbbbbak...............',
  '.......kkkkk.kkaabbbbbbbbcckkkkkkkkkkcccbbbbbbbbbkk.kkkkk.......',
  '.....kkaaaaakkaabbbbbkbbbbcccccccccccccbbbkbbbbbbbkkaaaaakk.....',
  '....kaaabbbbbbkbkkkkkikbbbcccccccccccccbbkgkkkkkbkaaabbbbbbk....',
  '...kaabbbbbbbbckggggggykbbbcccccccccccbbkyghghiikaabbbbbbbbck...',
  '..kaabbbbbcbbbckghhhhhhykbbbcccccccccbbkyghhhhiikabbbcbbbbbcck..',
  '.kaabbbbbcbbbcbkghhhhhhhybbbbbcccccbbbbyghhhhhiikbcbbbcbbbbbcck.',
  'kaabbbbbbcbbcbkgghhhhhhhhybbbbbcccbbbbygghhhhhiiikbcbbcbbbbbccck',
  'kabbbbbbcbbbcbkghhhhhhhhhhyyyyyyyyyyyygghhhhhhhiikbcbbbcbbbbccck',
  'kabbbbbbcbbcbbkghhhhhhhhhhhgggggggggggghhhhhhhhiikbbcbbcbbbbccck',
  'aabbbbbbcbbcbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbcbbcbbbbcccc',
  'abbbbbbbbbbcbkgghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiiikbcbbbbbbbcccc',
  'abbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbbbcccc',
  'abbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbbccccc',
  'abbbbbbbbbbbbkghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiikbbbbbbbbccccc',
  'abbbbbbbbbbbkgghhhhhhhhhyyyhyhyhyyyhhyhhhhhhhhhhiiikbbbbbbbccccc',
  'abbbbbbbbbbbkghhhhhhhhhhyhhhyhyhyhhhyhyhhhhhhhhhiiikbbbbbbcccccc',
  'kbbbbbbbbbbbkghhhhhhhhhhyyyhyyyhyyhhyyyhhhhhhhhiiiikbbbbbcccccck',
  'kabbbbbbbbbckghhhhhhhhhhhhyhyhyhyhhhyhyhhhhhhhhiiiikbbbbccccccck',
  'kbbbbbbbbbcckghhhhhhhhhhyyyhyhyhyyyhyhyhhhhhhhhiiiikbbbcccccccck',
  'akcbbbbbccccckhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiiikbbccccccccckc',
  'abkcccccccccckghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhiiiikcccccccccckcc',
  'abbkccccccccckghhhhhhhhhhhhhhhhiihhhhhhhhhhhhhiiiikccccccccckccc',
  'abbbkcccccccckghhhhhhhhhhhhhhhhiihhhhhhhhhhhhhiiiikcccccccckbccc',
  'abbbckkccccckkkhhhhhhhhhhhhhhhhiihhhhhhhhhhhhhiiikkkccccckkcbccc',
  'abbbbckkkkkkbbkghiiiiiiiiiiiiihiihiiiiiiiiiiiiiiikbbkkkkkkcbbccc',
  'abbbbbcabbbbbbkghhgggggggggggghiihgggggggggggiiiikbbbbccccbbbccc',
  'bbbbbbcbbbbbbbkhhhhhhhhhhhhhhhhiihhhhhhhhhhhhiiiikbbbbccccbbbccc',
  'cccccckccccccckiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiikccccccckcccccc',
  'cccccckcccccccckiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiikcccccccckcccccc',
  'cccccckcccccccckiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiiikcccccccckcccccc',
]
