// Rough carbohydrate reference used when no AI provider is configured.
// Values are carbs in grams for a typical serving.
const FOODS = [
  { name: 'roti', aliases: ['roti', 'chapati', 'phulka'], carbs: 30, serving: '1 medium' },
  { name: 'paratha', aliases: ['paratha', 'parantha'], carbs: 40, serving: '1 medium' },
  { name: 'naan', aliases: ['naan'], carbs: 50, serving: '1 piece' },
  { name: 'rice', aliases: ['rice', 'chawal'], carbs: 45, serving: '1 cup cooked' },
  { name: 'dal', aliases: ['dal', 'daal', 'lentils'], carbs: 20, serving: '1 cup' },
  { name: 'idli', aliases: ['idli', 'idly'], carbs: 12, serving: '1 piece' },
  { name: 'dosa', aliases: ['dosa', 'dosai'], carbs: 30, serving: '1 medium' },
  { name: 'poha', aliases: ['poha'], carbs: 40, serving: '1 cup' },
  { name: 'upma', aliases: ['upma'], carbs: 35, serving: '1 cup' },
  { name: 'banana', aliases: ['banana'], carbs: 27, serving: '1 medium' },
  { name: 'apple', aliases: ['apple'], carbs: 25, serving: '1 medium' },
  { name: 'orange', aliases: ['orange'], carbs: 15, serving: '1 medium' },
  { name: 'mango', aliases: ['mango'], carbs: 30, serving: '1 cup' },
  { name: 'milk', aliases: ['milk'], carbs: 12, serving: '1 cup' },
  { name: 'yogurt', aliases: ['yogurt', 'curd', 'dahi'], carbs: 12, serving: '1 cup' },
  { name: 'oats', aliases: ['oats', 'oatmeal'], carbs: 27, serving: '1 cup cooked' },
  { name: 'bread', aliases: ['bread', 'toast'], carbs: 15, serving: '1 slice' },
  { name: 'egg', aliases: ['egg', 'eggs'], carbs: 1, serving: '1 egg' },
  { name: 'chicken', aliases: ['chicken'], carbs: 0, serving: '100 g' },
  { name: 'fish', aliases: ['fish', 'salmon'], carbs: 0, serving: '100 g' },
  { name: 'paneer', aliases: ['paneer'], carbs: 3, serving: '100 g' },
  { name: 'potato', aliases: ['potato', 'aloo'], carbs: 30, serving: '1 medium' },
  { name: 'pasta', aliases: ['pasta', 'noodles'], carbs: 45, serving: '1 cup cooked' },
  { name: 'pizza', aliases: ['pizza'], carbs: 30, serving: '1 slice' },
  { name: 'burger', aliases: ['burger'], carbs: 35, serving: '1 burger' },
  { name: 'sandwich', aliases: ['sandwich'], carbs: 30, serving: '1 sandwich' },
  { name: 'salad', aliases: ['salad'], carbs: 10, serving: '1 bowl' },
  { name: 'juice', aliases: ['juice'], carbs: 26, serving: '1 cup' },
  { name: 'coffee', aliases: ['coffee'], carbs: 2, serving: '1 cup' },
  { name: 'tea', aliases: ['tea', 'chai'], carbs: 5, serving: '1 cup' },
  { name: 'chocolate', aliases: ['chocolate', 'candy'], carbs: 25, serving: '1 bar' },
  { name: 'cake', aliases: ['cake', 'cookie', 'biscuit'], carbs: 30, serving: '1 piece' },
];

function findFood(word) {
  return FOODS.find((food) => food.aliases.includes(word));
}

// Very rough: looks for "<quantity> <food>" or "<food>" tokens.
function estimateCarbsFromText(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const items = [];
  for (let i = 0; i < words.length; i += 1) {
    const food = findFood(words[i]);
    if (!food) continue;
    let quantity = 1;
    const maybeNumber = Number(words[i - 1]);
    if (Number.isFinite(maybeNumber) && maybeNumber > 0 && maybeNumber <= 10) {
      quantity = maybeNumber;
    }
    items.push({
      food: food.name,
      quantity,
      serving: food.serving,
      carbs: Math.round(food.carbs * quantity),
    });
  }

  const totalCarbs = items.reduce((sum, item) => sum + item.carbs, 0);
  return {
    items,
    totalCarbs,
    note:
      items.length === 0
        ? 'Nothing was recognised in that description. Try naming the foods, e.g. "2 roti, dal, 1 cup rice".'
        : 'Rough estimate from the built-in food table. Check portions before dosing.',
  };
}

module.exports = { FOODS, estimateCarbsFromText, findFood };
