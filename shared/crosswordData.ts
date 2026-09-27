import { CluePrivate, CluePublic, GridCell } from './types.js';

export const GRID_ROWS = 15;
export const GRID_COLS = 18;

export const COMPUTER_NETWORKS_CLUES: CluePrivate[] = [
  // Down clues
  {
    id: 1,
    number: 1,
    direction: 'down',
    answer: 'PACKET',
    clue: 'Small unit of data transmitted across a network',
    length: 6,
    row: 0,
    col: 5,
  },
  {
    id: 2,
    number: 2,
    direction: 'down',
    answer: 'MAC',
    clue: 'Unique hardware address assigned to a network interface',
    length: 3,
    row: 0,
    col: 8,
  },
  {
    id: 3,
    number: 3,
    direction: 'down',
    answer: 'HTTPS',
    clue: 'Secure version of HTTP that uses encryption',
    length: 5,
    row: 0,
    col: 12,
  },
  {
    id: 6,
    number: 6,
    direction: 'down',
    answer: 'WAN',
    clue: 'Network connecting devices across a large geographical area',
    length: 3,
    row: 1,
    col: 17,
  },
  {
    id: 8,
    number: 8,
    direction: 'down',
    answer: 'TOPOLOGY',
    clue: 'Physical or logical arrangement of devices in a network',
    length: 8,
    row: 3,
    col: 15,
  },
  {
    id: 13,
    number: 13,
    direction: 'down',
    answer: 'PING',
    clue: 'Network utility used to test whether a device is reachable',
    length: 4,
    row: 8,
    col: 13,
  },
  {
    id: 14,
    number: 14,
    direction: 'down',
    answer: 'DNS',
    clue: 'System that translates domain names into IP addresses',
    length: 3,
    row: 9,
    col: 2,
  },
  {
    id: 15,
    number: 15,
    direction: 'down',
    answer: 'ROUTER',
    clue: 'Device that forwards packets between different networks',
    length: 6,
    row: 9,
    col: 6,
  },
  {
    id: 16,
    number: 16,
    direction: 'down',
    answer: 'SWITCH',
    clue: 'Device that connects devices within a network and forwards frames',
    length: 6,
    row: 9,
    col: 9,
  },
  {
    id: 19,
    number: 19,
    direction: 'down',
    answer: 'HUB',
    clue: 'Device that broadcasts incoming data to all connected ports',
    length: 3,
    row: 12,
    col: 11,
  },
  {
    id: 20,
    number: 20,
    direction: 'down',
    answer: 'UDP',
    clue: 'Connectionless transport protocol',
    length: 3,
    row: 12,
    col: 14,
  },

  // Across clues
  {
    id: 4,
    number: 4,
    direction: 'across',
    answer: 'MAN',
    clue: 'Network designed to cover a metropolitan or city area',
    length: 3,
    row: 1,
    col: 4,
  },
  {
    id: 5,
    number: 5,
    direction: 'across',
    answer: 'FTP',
    clue: 'Protocol used for transferring files over a network',
    length: 3,
    row: 1,
    col: 11,
  },
  {
    id: 7,
    number: 7,
    direction: 'across',
    answer: 'HTTP',
    clue: 'Protocol used to transfer web resources',
    length: 4,
    row: 3,
    col: 9,
  },
  {
    id: 9,
    number: 9,
    direction: 'across',
    answer: 'SUBNET',
    clue: 'Smaller logical division of an IP network',
    length: 6,
    row: 5,
    col: 0,
  },
  {
    id: 10,
    number: 10,
    direction: 'across',
    answer: 'DHCP',
    clue: 'Protocol that automatically assigns IP addresses to devices',
    length: 4,
    row: 7,
    col: 1,
  },
  {
    id: 11,
    number: 11,
    direction: 'across',
    answer: 'FIREWALL',
    clue: 'Security system that monitors and controls network traffic',
    length: 8,
    row: 7,
    col: 8,
  },
  {
    id: 12,
    number: 12,
    direction: 'across',
    answer: 'IP',
    clue: 'Logical address used to identify a device on a network',
    length: 2,
    row: 8,
    col: 12,
  },
  {
    id: 17,
    number: 17,
    direction: 'across',
    answer: 'LAN',
    clue: 'Network covering a small geographical area',
    length: 3,
    row: 10,
    col: 0,
  },
  {
    id: 18,
    number: 18,
    direction: 'across',
    answer: 'TCP',
    clue: 'Reliable, connection-oriented transport protocol',
    length: 3,
    row: 12,
    col: 6,
  },
];

// Generate Grid Cells without leaking answers
export function buildGridCells(): GridCell[][] {
  const cells: GridCell[][] = [];

  for (let r = 0; r < GRID_ROWS; r++) {
    const row: GridCell[] = [];
    for (let c = 0; c < GRID_COLS; c++) {
      row.push({
        row: r,
        col: c,
        isPlayable: false,
      });
    }
    cells.push(row);
  }

  // Mark clue start and cells
  for (const clue of COMPUTER_NETWORKS_CLUES) {
    const startCell = cells[clue.row][clue.col];
    startCell.clueNumber = clue.number;

    for (let i = 0; i < clue.length; i++) {
      const cr = clue.row + (clue.direction === 'down' ? i : 0);
      const cc = clue.col + (clue.direction === 'across' ? i : 0);
      const targetCell = cells[cr][cc];
      targetCell.isPlayable = true;

      if (clue.direction === 'across') {
        targetCell.acrossClueId = clue.id;
      } else {
        targetCell.downClueId = clue.id;
      }
    }
  }

  return cells;
}

// Return public clue list without answers for security
export function getPublicClues(): CluePublic[] {
  return COMPUTER_NETWORKS_CLUES.map((c) => ({
    id: c.id,
    number: c.number,
    direction: c.direction,
    clue: c.clue,
    length: c.length,
    row: c.row,
    col: c.col,
  })).sort((a, b) => a.number - b.number);
}
