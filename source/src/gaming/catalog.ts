import type { ExtraMove, ExtraView } from "../../shared/game-types";
export type GameKey =
  | "pool"
  | "chess"
  | "jackaroo"
  | "connect4"
  | "reversi"
  | "dots"
  | "tictactoe"
  | "carrom"
  | "draw"
  | "spy"
  | "ludo"
  | "snakes"
  | "dominoes"
  | "checkers"
  | "mancala"
  | "memory"
  | "seabattle"
  | "crazy8"
  | "hearts"
  | "spades"
  | "dice"
  | "fruit"
  | "greedy"
  | "roulette"
  | "mines";
export type EntryMode = "free" | "coins" | "crystals";
export type GameMove = ExtraMove & {
  cell?: number;
  from?: string;
  to?: string;
  promotion?: string;
  card?: number;
  marble?: number;
  steps?: number;
  second?: number;
  split?: number;
  target?: number;
  discard?: boolean;
};
export type Table = {
  clockOffset?: number;
  id: string;
  host_id: string;
  game_key: GameKey;
  currency: EntryMode;
  price: number;
  version: number;
  status: "lobby" | "running" | "finished" | "cancelled";
  players: { id: string; name: string }[];
  turnDeadline: string;
  state: {
    extra?: ExtraView;
    deckCount?: number;
    turn: number;
    board: number[];
    result: string | null;
    winners: number[];
    moves: string[];
    edges: number[];
    boxes: number[];
    marbles: number[];
    hand: number[];
    handCounts: number[];
    lastCard: number | null;
    legal: GameMove[];
    chessBoard: (string | null)[];
    check: boolean;
  };
};
export const games: {
  key: GameKey;
  title: string;
  tag: string;
  seats: number;
  accent: string;
  symbol: string;
  rules: string;
}[] = [
  { key: "pool", title: "8-Ball Pool", tag: "Aim & position · 2 players", seats: 2, accent: "#76BFA6", symbol: "8", rules: "Snugglee eight-ball house rules. First legal pot after the break assigns solids or stripes. Contact your own group first; after clearing all seven, call a pocket and pot the eight to win. An early eight, wrong pocket or eight with a scratch loses. A legal break pots an object ball or sends four object balls to cushions; eight on break is respotted. Fouls give the opponent ball in hand. A legal own pot continues your turn." },
  {
    key: "carrom",
    title: "Carrom",
    tag: "Precision · 2 players",
    seats: 2,
    accent: "#D5B782",
    symbol: "◉",
    rules:
      "Aim on the board, choose striker position and power, then shoot. Seat 1 plays ivory; seat 2 charcoal. Pocket your nine discs. The red queen must be covered with one of your discs on the NEXT shot. An uncovered queen returns. Pocketing your own disc gives another shot; an opponent disc or striker ends your turn. Striker fouls return one of your pocketed discs. Your final disc returns if the queen is not yet covered. Snugglee single-board house rules.",
  },
  {
    key: "draw",
    title: "Draw & Guess",
    tag: "Create together · 4 players",
    seats: 4,
    accent: "#C4AD8F",
    symbol: "✎",
    rules:
      "Eight rounds, two drawing turns each. Only the drawer sees the word. Draw with your finger; the other players type guesses. Each round lasts two minutes; the drawer may reveal early. Correct guesses award 85, 70 and 55 points in order and 25 to the drawer. Maximum 20 guesses per person and 80 strokes per round. The drawer advances after reveal. Highest score wins.",
  },
  {
    key: "spy",
    title: "Who's the Spy?",
    tag: "Voice party · 4 players",
    seats: 4,
    accent: "#A59CB8",
    symbol: "◎",
    rules:
      "One randomly assigned spy does not know the secret location. Other players see it privately. Ask each other questions in the voice room without naming it. After at least 30 seconds, vote once for another player. A unique top vote catches the spy; a tie lets the spy escape. The spy may guess the location once during discussion: correct wins, incorrect loses. Voting locks the spy's guess. Spectators cannot see roles.",
  },
  {
    key: "ludo",
    title: "Ludo",
    tag: "Race home · 4 players",
    seats: 4,
    accent: "#91B5A4",
    symbol: "✣",
    rules:
      "Roll six to leave the yard. Move four tokens around the 52-cell track and into your private home lane; an exact roll is needed to finish. Safe starred squares protect tokens. Landing on an opponent elsewhere sends it to the yard. Sixes, captures and reaching home grant another turn. Three consecutive sixes lose the turn. Stacked tokens do not block movement in this house variant. First to bring all four home wins.",
  },
  {
    key: "fruit",
    title: "Fruit Party",
    tag: "Match three · 2 players",
    seats: 2,
    accent: "#B6B77B",
    symbol: "◇",
    rules:
      "Swap adjacent fruit to form a row or column of three. The server clears matches, drops new fruit and scores cascades at 10 points per fruit. Fifteen moves each; highest score wins. No legal swaps triggers a fresh board. Points are match scores, not wallet currency. Greedy Wheel is a separate game in the Arcade category.",
  },
  {
    key: "greedy",
    title: "Greedy Wheel",
    tag: "Push your luck · 2 players",
    seats: 2,
    accent: "#CAAE78",
    symbol: "✺",
    rules:
      "Five rounds each. Spin to build an unbanked total or bank it and end your turn. Eight equally likely segments: bust, 10, 20, 30, bust, 40, 20, 60. Bust loses the current round's unbanked points. At 500, points bank automatically. Highest banked score wins. Scores never convert to coins, crystals or cash.",
  },
  {
    key: "roulette",
    title: "Snugglee Roulette",
    tag: "Prediction duel · 2 players",
    seats: 2,
    accent: "#B18F86",
    symbol: "◌",
    rules:
      "Ten prediction rounds. Both players lock a private number (0–36) or red/black prediction. The server then draws uniformly from 37 numbers. Correct number earns 36 match points; correct colour earns 2; zero has no colour. Highest total wins. These are score points only: there are no stakes, wallet prizes or cash payouts.",
  },
  {
    key: "dominoes",
    title: "Dominoes",
    tag: "Draw game · 2 players",
    seats: 2,
    accent: "#BFC7B7",
    symbol: "⠿",
    rules:
      "Double-six set, seven private tiles each. Play a matching tile on either end of the chain. If none fit, draw until you can play. If the boneyard is empty, pass. First empty hand wins. When both players pass consecutively, the lower remaining pip total wins; equal totals draw.",
  },
  {
    key: "checkers",
    title: "Checkers",
    tag: "English draughts · 2 players",
    seats: 2,
    accent: "#B79582",
    symbol: "⦿",
    rules:
      "Move diagonally forward on dark squares. Captures are mandatory; finish every available jump with the same piece. Reach the far row to become a king and end that move. Kings move and capture in both directions. Capture every opposing piece or leave the opponent unable to move to win. Eighty moves without a capture or promotion draw.",
  },
  {
    key: "mancala",
    title: "Mancala",
    tag: "Kalah · 2 players",
    seats: 2,
    accent: "#C0A582",
    symbol: "⁙",
    rules:
      "Pick a pit on your side and sow its stones counterclockwise, skipping the opponent's store. Ending in your store grants another turn. Ending in an empty own pit captures that stone and the opposite pit when it holds stones. When either side is empty, sweep remaining stones into its owner's store. Most stones wins.",
  },
  {
    key: "seabattle",
    title: "Sea Battle",
    tag: "Hidden fleets · 2 players",
    seats: 2,
    accent: "#82AFC6",
    symbol: "⌖",
    rules:
      "Place straight ships of lengths 4, 3, 2 and 2 on your 8×8 board, then lock the fleet. Ships cannot overlap. Both fleets stay private. Take turns firing at untried squares, hit or miss. Sink all eleven occupied squares to win. Spectators can see shots but never the hidden fleets.",
  },
  {
    key: "crazy8",
    title: "Crazy Eights",
    tag: "Card duel · 2 players",
    seats: 2,
    accent: "#A39EC6",
    symbol: "8",
    rules:
      "Seven private cards each. Match the top card's rank or the active suit. Eights are wild: choose the next suit. If no card can be played, draw one and end your turn. The deck recycles discards while preserving the top card. First empty hand wins. A blocked game is decided by remaining card counts. Classic Crazy Eights; not an UNO ruleset.",
  },
  {
    key: "hearts",
    title: "Hearts",
    tag: "Avoid the points · 4 players",
    seats: 4,
    accent: "#C39794",
    symbol: "♡",
    rules:
      "One 13-trick deal; no passing. Two of clubs leads. Follow suit when possible. Hearts cannot lead before broken unless your hand contains only hearts. No point cards on the first trick when a non-point card is possible. Hearts cost 1, queen of spades 13. Take all 26 to give each opponent 26 instead. Lowest total wins.",
  },
  {
    key: "spades",
    title: "Spades",
    tag: "Team tricks · 4 players",
    seats: 4,
    accent: "#92A7A4",
    symbol: "♠",
    rules:
      "One deal; seats 1+3 versus 2+4. Bid 0–13 tricks individually, then follow suit when possible. Spades trump other suits and cannot lead until broken unless only spades remain. Making the team bid scores 10 per bid trick plus one per extra trick; missing loses 10 per bid trick. A nil bid adds 100 if you take no tricks, otherwise subtracts 100. No bag accumulation across matches.",
  },
  {
    key: "dice",
    title: "Dice Party",
    tag: "Roll & score · 2 players",
    seats: 2,
    accent: "#C1B79C",
    symbol: "⚄",
    rules:
      "Five dice, up to three rolls per turn. Hold any dice between rolls and choose an unused category to score. Upper section scores matching dice; 63 upper points adds 35. Three/four of a kind score the dice total. Full house 25; small straight 30; large straight 40; five of a kind 50; chance sums all dice. No repeated five-kind bonus. Thirteen turns each; highest total wins.",
  },
  {
    key: "snakes",
    title: "Snakes & Ladders",
    tag: "Classic race · 2 players",
    seats: 2,
    accent: "#99BA9D",
    symbol: "↗",
    rules:
      "Roll and move from 0 to 100. Landing on a ladder climbs it; a snake slides down. An exact roll is required to reach 100. Rolls always alternate, including sixes. First to 100 wins.",
  },
  {
    key: "memory",
    title: "Memory Match",
    tag: "Find the pairs · 2 players",
    seats: 2,
    accent: "#B5A5C3",
    symbol: "▧",
    rules:
      "Reveal two cards. A pair earns a point and another turn. On a mismatch, both cards remain visible until you tap Continue; then they turn face down and play passes. Twelve pairs; highest score wins. Hidden faces are never sent to the app.",
  },
  {
    key: "mines",
    title: "Mine Duel",
    tag: "Explore carefully · 2 players",
    seats: 2,
    accent: "#A6B7A3",
    symbol: "⌘",
    rules:
      "Take turns opening an 8×8 field containing ten hidden mines. A safe square earns 1 and shows the adjacent mine count. A mine costs 3. All 64 squares are played; highest score wins. This is Snugglee's turn-based score variant, with no flags or flood reveal.",
  },
  {
    key: "chess",
    title: "Chess",
    tag: "Strategy · 2 players",
    seats: 2,
    accent: "#D5B782",
    symbol: "♞",
    rules:
      "White moves first. Tap a piece, then a highlighted destination. Castling, en passant, promotion, checkmate and draws are enforced. Choose a promotion piece before moving a pawn to the last rank. Ten minutes of inactivity cancels the table and refunds entries.",
  },
  {
    key: "jackaroo",
    title: "Jackaroo",
    tag: "Teams · 4 players",
    seats: 4,
    accent: "#7CC6B3",
    symbol: "◈",
    rules:
      "Snugglee house rules v1: seats 1+3 play against 2+4. Bring all eight team marbles into the safe lanes. Four-card hands; no card exchange. Ace launches or moves 1/11; King launches only; Queen 12; Jack swaps a controlled track marble with another player's unprotected track marble; 4 backwards; 7 moves seven or splits over two marbles. Other cards move their value. Own-start marbles block capture and passage. You cannot pass your own marble. Other track marbles are captured on landing, including teammates. No blocking-pair rule. Safe lanes require an exact count; backward movement cannot enter a safe lane. Once your four marbles are safe, control your teammate's. Discard one card only if your entire hand has no legal move. This is not Plato or Jawaker's exact ruleset.",
  },
  {
    key: "connect4",
    title: "Four in a Row",
    tag: "Quick duel · 2 players",
    seats: 2,
    accent: "#80AFDB",
    symbol: "●",
    rules:
      "Tap a column to drop a disc. Connect four of your colour horizontally, vertically or diagonally. A full board without a winning line is a draw.",
  },
  {
    key: "reversi",
    title: "Reversi",
    tag: "Territory · 2 players",
    seats: 2,
    accent: "#90B8A4",
    symbol: "◐",
    rules:
      "Place a disc on a highlighted square to sandwich and flip opposing discs. If a player has no legal move their turn is passed automatically. When neither can move, the player with more discs wins.",
  },
  {
    key: "dots",
    title: "Dots & Boxes",
    tag: "Tactics · 2 players",
    seats: 2,
    accent: "#BAA3CE",
    symbol: "▦",
    rules:
      "Tap an unused line between dots. Complete the fourth side of a box to claim it and take another turn. Most boxes wins.",
  },
  {
    key: "tictactoe",
    title: "Tic-tac-toe",
    tag: "Quick duel · 2 players",
    seats: 2,
    accent: "#C5A09A",
    symbol: "×",
    rules:
      "X goes first. Take turns placing X or O in an empty square. Three in a row wins; a full board without a line is a draw.",
  },
];
export const gameInfo = (key: GameKey) => games.find((g) => g.key === key)!;
export const playerColors = ["#82B8E2", "#EDB878", "#A79BDD", "#80C9AE"];
export const cardName = (card: number) =>
  ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][
    card % 13
  ] + ["♠", "♥", "♦", "♣"][Math.floor(card / 13)];
