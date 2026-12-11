// Display metadata. Rank eligibility always comes from the server.
const ranks = Object.freeze([
  Object.freeze({ name: 'Knight', accent: '#A6D6FA', dark: '#18334E', highlight: '#E7F6FF' }),
  Object.freeze({ name: 'Baron', accent: '#82D8AF', dark: '#153B31', highlight: '#D7F9E6' }),
  Object.freeze({ name: 'Viscount', accent: '#C5A1F5', dark: '#37234F', highlight: '#F4E3FF' }),
  Object.freeze({ name: 'Count', accent: '#B3C7FE', dark: '#263A67', highlight: '#FCDEA0' }),
  Object.freeze({ name: 'Marquis', accent: '#FFA6A9', dark: '#53222E', highlight: '#FFE0B2' }),
]);

exports.nobilityRank = function nobilityRank(tier) {
  return Number.isInteger(tier) && tier >= 1 && tier <= ranks.length ? ranks[tier - 1] : null;
};
