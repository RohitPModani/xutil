import { date, fix, num, plainNumber, pos, select, showNumber, unit, type Cell, type FieldDef, type Specs } from './engine';
import { day, DAY, plus, utc } from './shared';

const nan = Number.isNaN;
const KG = 0.45359237;
const NOTE = 'For information only. It does not replace advice from a doctor.';

/* Shared body fields: every tool that asks for height or weight asks the same way. */
const units = select('u', 'Units', [['m', 'Metric (kg, cm)'], ['i', 'Imperial (lb, ft, in)']]);
const metric = (r: Record<string, string>) => r.u === 'm';
const imperial = (r: Record<string, string>) => r.u === 'i';
const weight: FieldDef[] = [num('kg', 'Weight (kg)', 70, { min: 2, max: 650, when: metric }), num('lb', 'Weight (lb)', 154, { min: 4, max: 1400, when: imperial })];
const height: FieldDef[] = [num('cm', 'Height (cm)', 175, { min: 50, max: 275, when: metric }), num('ft', 'Height (ft)', 5, { min: 1, max: 9, int: true, when: imperial }), num('in', 'and inches', 9, { min: 0, max: 11.99, when: imperial })];
const sex = select('sex', 'Sex', [['m', 'Male'], ['f', 'Female']], undefined, { hint: 'The formula was fitted separately for each.' });
const age = num('age', 'Age (years)', 30, { min: 15, max: 110 });
const kgOf = (n: Record<string, number>, s: Record<string, string>) => (s.u === 'm' ? n.kg : n.lb * KG);
const cmOf = (n: Record<string, number>, s: Record<string, string>) => (s.u === 'm' ? n.cm : (n.ft * 12 + n.in) * 2.54);
const shown = (kg: number, s: Record<string, string>): Cell => (s.u === 'm' ? unit(kg, 'kg', 1) : unit(kg / KG, 'lb', 1));
const range = (a: number, b: number, s: Record<string, string>): Cell => {
  const k = s.u === 'm' ? 1 : KG;
  const t = `${fix(a / k, 1)} to ${fix(b / k, 1)} ${s.u === 'm' ? 'kg' : 'lb'}`;
  return { show: t, copy: t };
};
const kcal = (n: number) => unit(Math.round(n), 'kcal');
const pc = (n: number, dp = 1): Cell => ({ show: `${fix(n, dp)}%`, copy: String(fix(n, dp)) });

const ACTIVITY: [string, string][] = [['1.2', 'Little or no exercise'], ['1.375', 'Light exercise, 1 to 3 days a week'], ['1.55', 'Moderate exercise, 3 to 5 days a week'], ['1.725', 'Hard exercise, 6 to 7 days a week'], ['1.9', 'Physical job or training twice a day']];
const bmr = (kg: number, cm: number, years: number, male: boolean) => 10 * kg + 6.25 * cm - 5 * years + (male ? 5 : -161);

/** 1:02:03 or 62:03 or 45 (minutes) → seconds. */
const clock = (total: number) => {
  const s = Math.round(total);
  const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const time: FieldDef[] = [num('h', 'Hours', 0, { min: 0, max: 200, int: true }), num('m', 'Minutes', 25, { min: 0, max: 10000 }), num('s', 'Seconds', 0, { min: 0, max: 100000 })];
const seconds = (n: Record<string, number>) => {
  const t = n.h * 3600 + n.m * 60 + n.s;
  if (!(t > 0)) throw new Error('Enter a time greater than zero.');
  return t;
};
const RACES: [string, string][] = [['5000', '5 km'], ['10000', '10 km'], ['21097.5', 'Half marathon'], ['42195', 'Marathon'], ['1609.344', '1 mile'], ['3000', '3 km'], ['15000', '15 km'], ['custom', 'Other']];

const gestation = (days: number) => `${Math.floor(days / 7)} weeks ${days % 7} days`;

const specs: Specs = {
  'bmi-calculator': {
    fields: [units, ...weight, ...height, select('scale', 'Cut-offs', [['w', 'WHO standard'], ['a', 'WHO for Asian populations']])],
    run: ({ n, s }) => {
      const m = cmOf(n, s) / 100;
      const v = kgOf(n, s) / (m * m);
      const [over, obese] = s.scale === 'w' ? [25, 30] : [23, 27.5];
      const b = fix(v, 1);
      const kind = b < 18.5 ? 'Underweight' : b < over ? 'Healthy weight' : b < obese ? (s.scale === 'w' ? 'Overweight' : 'Increased risk') : s.scale === 'a' ? 'High risk' : b < 35 ? 'Obesity, class 1' : b < 40 ? 'Obesity, class 2' : 'Obesity, class 3';
      return { rows: [['BMI', b], ['Category', kind], ['Healthy weight for your height', range(18.5 * m * m, (over - 0.1) * m * m, s)], ['Share of the upper limit', pc((v / over) * 100, 0)], ['Ponderal index', unit(v / m, 'kg/m³', 1)]], note: NOTE };
    },
    about: {
      seo: 'BMI Calculator: Metric and Imperial',
      intro: 'A BMI calculator for adults in kilograms and centimetres or pounds and feet, with the WHO category and the healthy weight range for your height.',
      notes: ['BMI = weight in kg ÷ (height in m)².', 'The WHO standard counts 18.5 to 24.9 as healthy. For Asian populations it suggests action at 23 and 27.5, because risks rise earlier.', 'It cannot tell muscle from fat, and it is not meant for children, pregnancy or very muscular people.'],
      example: '70 kg and 175 cm\n22.9, healthy weight',
      faq: [
        ['What is a healthy BMI?', '18.5 to 24.9 for most adults. The risk of disease rises gradually outside that range, not suddenly at its edges.'],
        ['Is BMI accurate for athletes?', 'Often not. Muscle is dense, so a fit person can count as overweight. Waist size or body fat says more.'],
        ['Can I use it for my child?', 'No. Children are compared with others of the same age and sex on percentile charts.'],
      ],
    },
  },
  'bmr-calculator': {
    fields: [units, sex, age, ...weight, ...height, num('bf', 'Body fat (%)', '', { optional: true, min: 2, max: 70, hint: 'Adds the Katch–McArdle estimate.' })],
    run: ({ n, s }) => {
      const [kg, cm, male] = [kgOf(n, s), cmOf(n, s), s.sex === 'm'];
      const main = bmr(kg, cm, n.age, male);
      const harris = male ? 88.362 + 13.397 * kg + 4.799 * cm - 5.677 * n.age : 447.593 + 9.247 * kg + 3.098 * cm - 4.33 * n.age;
      if (main <= 0) throw new Error('Those measurements are outside what the formula can handle.');
      return { rows: [['BMR (Mifflin–St Jeor)', kcal(main)], ['BMR (Harris–Benedict, revised)', kcal(harris)], ...(nan(n.bf) ? [] : ([['BMR (Katch–McArdle)', kcal(370 + 21.6 * kg * (1 - n.bf / 100))]] as [string, Cell][])), ['Per hour', kcal(main / 24)], ['In kilojoules', unit(Math.round(main * 4.184), 'kJ')]], note: NOTE };
    },
    about: {
      seo: 'BMR Calculator: Calories Burned at Rest',
      intro: 'A BMR calculator for the calories your body burns at complete rest, using the Mifflin–St Jeor, Harris–Benedict and Katch–McArdle formulas.',
      notes: ['Mifflin–St Jeor is 10 × kg + 6.25 × cm − 5 × age, plus 5 for men or minus 161 for women. It is usually the closest for the general population.', 'Katch–McArdle uses lean mass, which suits people who know their body fat.', 'Real values differ from any formula by about 10%.'],
      example: 'Man, 30, 70 kg, 175 cm\n1,649 kcal a day',
      faq: [
        ['What is BMR?', 'Basal metabolic rate: the energy needed for breathing, circulation and body heat over a day without moving.'],
        ['Should I eat below my BMR?', 'Not without medical advice. For weight loss take the deficit from your total daily use, not from your BMR.'],
        ['How can I raise it?', 'Muscle burns a little more than fat at rest, but the effect is small. Moving more has a much larger effect on total calories.'],
      ],
    },
  },
  'tdee-calculator': {
    fields: [units, sex, age, ...weight, ...height, select('act', 'Activity', ACTIVITY, '1.375')],
    run: ({ n, s }) => {
      const base = bmr(kgOf(n, s), cmOf(n, s), n.age, s.sex === 'm');
      if (base <= 0) throw new Error('Those measurements are outside what the formula can handle.');
      const t = base * Number(s.act);
      const floor = s.sex === 'm' ? 1500 : 1200;
      const lose = (d: number): Cell => (t - d < floor ? `Below ${floor.toLocaleString('en-US')} kcal: ask a doctor first` : kcal(t - d));
      return { rows: [['To keep your weight', kcal(t)], ['To lose 0.25 kg a week', lose(275)], ['To lose 0.5 kg a week', lose(550)], ['To gain 0.25 kg a week', kcal(t + 275)], ['BMR', kcal(base)]], note: NOTE };
    },
    about: {
      seo: 'TDEE Calculator: Daily Calorie Needs',
      intro: 'A TDEE calculator that estimates how many calories you use in a day at your level of activity, and what to eat to keep, lose or gain weight.',
      notes: ['TDEE = BMR (Mifflin–St Jeor) × an activity factor from 1.2 to 1.9.', 'A deficit of about 7,700 kcal is taken as one kilogram of fat, so 550 kcal a day is about half a kilogram a week.', 'Targets below 1,200 kcal for women or 1,500 kcal for men are not shown, because they need medical supervision.', 'Weigh yourself for a few weeks and adjust. Most people overestimate their activity.'],
      example: 'Man, 30, 70 kg, 175 cm, light exercise\n2,267 kcal',
      faq: [
        ['What does TDEE stand for?', 'Total daily energy expenditure: everything you burn in a day, including rest, movement and digestion.'],
        ['Why does weight loss slow down?', 'A lighter body needs less energy, and people tend to move less in a deficit. Work it out again after every few kilograms.'],
        ['Which activity level should I choose?', 'When in doubt, the lower one. An hour at the gym three times a week with a desk job is light to moderate.'],
      ],
    },
  },
  'macro-calculator': {
    fields: [num('k', 'Calories a day', 2200, { min: 500, max: 10000 }), num('p', 'Protein (%)', 30, { min: 0, max: 100 }), num('f', 'Fat (%)', 30, { min: 0, max: 100 }), num('c', 'Carbohydrate (%)', 40, { min: 0, max: 100 }), num('m', 'Meals a day', 3, { min: 1, max: 12, int: true })],
    run: ({ n }) => {
      const sum = n.p + n.f + n.c;
      if (Math.abs(sum - 100) > 0.01) throw new Error(`The three shares add up to ${showNumber(fix(sum, 2))}%. They must add up to 100%.`);
      const g = { p: (n.k * n.p) / 400, f: (n.k * n.f) / 900, c: (n.k * n.c) / 400 };
      const row = (l: string, x: number, share: number, per: number): Cell[] => [l, fix(x, 1), Math.round(x * per), fix(x / n.m, 1), `${plainNumber(share)}%`];
      return { rows: [['Protein', unit(g.p, 'g', 0)], ['Fat', unit(g.f, 'g', 0)], ['Carbohydrate', unit(g.c, 'g', 0)]], table: { caption: 'By day and by meal', head: ['', 'Grams a day', 'kcal', 'Grams a meal', 'Share'], rows: [row('Protein', g.p, n.p, 4), row('Fat', g.f, n.f, 9), row('Carbohydrate', g.c, n.c, 4)] } };
    },
    about: {
      seo: 'Macro Calculator: Protein, Fat and Carbs in Grams',
      intro: 'A macro calculator that turns daily calories and a split of protein, fat and carbohydrate into grams a day and grams a meal.',
      notes: ['Protein and carbohydrate have 4 kcal per gram, fat has 9.', 'The three shares must add up to 100%.', 'General guidance for adults is 45 to 65% carbohydrate, 20 to 35% fat and 10 to 35% protein.'],
      example: '2,200 kcal at 30/30/40\n165 g protein, 73 g fat, 220 g carbohydrate',
      faq: [
        ['How much protein do I need?', 'At least 0.8 g per kg of body weight. People who train with weights usually aim for 1.6 to 2.2 g.'],
        ['What is a keto split?', 'Roughly 70 to 75% fat, 20 to 25% protein and 5% carbohydrate.'],
        ['Where does alcohol fit in?', 'It has 7 kcal per gram and counts towards your calories, but it is none of the three macros.'],
      ],
    },
  },
  'body-fat-calculator': {
    fields: [units, sex, ...height, num('waist', 'Waist', 85, { gt: 0, hint: 'In cm, or inches for imperial. At the navel for men, at the narrowest point for women.' }), num('neck', 'Neck', 38, { gt: 0, hint: 'Below the larynx.' }), num('hip', 'Hips', 95, { gt: 0, when: (r) => r.sex === 'f' }), ...weight],
    run: ({ n, s }) => {
      const k = s.u === 'm' ? 1 : 2.54;
      const [h, w, nk, hp] = [cmOf(n, s), n.waist * k, n.neck * k, n.hip * k];
      const girth = s.sex === 'm' ? w - nk : w + hp - nk;
      if (!(girth > 0)) throw new Error(s.sex === 'm' ? 'The waist must be larger than the neck. Check the measurements.' : 'Waist and hips together must be larger than the neck. Check the measurements.');
      const v = s.sex === 'm' ? 495 / (1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(h)) - 450 : 495 / (1.29579 - 0.35004 * Math.log10(girth) + 0.221 * Math.log10(h)) - 450;
      if (!(v >= 2 && v <= 75)) throw new Error('Those measurements give a body fat outside 2 to 75%. Check them and the units.');
      const kg = kgOf(n, s);
      const cut: [number, string][] = s.sex === 'm' ? [[6, 'Essential fat'], [14, 'Athletic'], [18, 'Fit'], [25, 'Average']] : [[14, 'Essential fat'], [21, 'Athletic'], [25, 'Fit'], [32, 'Average']];
      return { rows: [['Body fat', pc(v)], ['Category', cut.find(([c]) => v < c)?.[1] ?? 'Above average'], ['Fat mass', shown((kg * v) / 100, s)], ['Lean mass', shown(kg * (1 - v / 100), s)]], note: NOTE };
    },
    about: {
      seo: 'Body Fat Calculator (US Navy Method)',
      intro: 'A body fat calculator that uses the US Navy tape-measure method: height, waist and neck, plus hips for women, in centimetres or inches.',
      how: ['Measure with a soft tape, relaxed, without pulling it tight.', 'Enter height, waist and neck, and hips for women.', 'Read body fat, fat mass and lean mass.'],
      notes: ['The formula by Hodgdon and Beckett is typically within 3 to 4 percentage points of laboratory methods.', 'The categories are those published by the American Council on Exercise.', 'Measure at the same time of day to follow changes; the trend tells more than one value.'],
      example: 'Man, 175 cm, waist 85, neck 38\n16.9%',
      faq: [
        ['What body fat is healthy?', 'Roughly 10 to 25% for men and 18 to 32% for women. It rises somewhat with age.'],
        ['How does it compare with a smart scale?', 'Scales send a small current through the body and swing with how much you have drunk. The tape is steadier from day to day.'],
        ['Why do women need the hip measurement?', 'Women store more fat at the hips, so the formula needs it to be accurate.'],
      ],
    },
  },
  'ideal-weight-calculator': {
    fields: [units, sex, ...height],
    run: ({ n, s }) => {
      const cm = cmOf(n, s);
      const inch = cm / 2.54 - 60;
      const m = cm / 100;
      const male = s.sex === 'm';
      if (inch < 0) throw new Error('These formulas start at a height of 5 feet (152.4 cm). Use the BMI calculator for smaller heights.');
      const f = (base: number, per: number) => base + per * inch;
      const list: [string, number][] = [['Devine (1974)', male ? f(50, 2.3) : f(45.5, 2.3)], ['Robinson (1983)', male ? f(52, 1.9) : f(49, 1.7)], ['Miller (1983)', male ? f(56.2, 1.41) : f(53.1, 1.36)], ['Hamwi (1964)', male ? f(48, 2.7) : f(45.5, 2.2)]];
      return { rows: [['Healthy BMI range', range(18.5 * m * m, 24.9 * m * m, s)], ['Average of the formulas', shown(list.reduce((a, [, v]) => a + v, 0) / 4, s)], ...list.map(([l, v]): [string, Cell] => [l, shown(v, s)])], note: NOTE };
    },
    about: {
      seo: 'Ideal Weight Calculator: 4 Formulas Compared',
      intro: 'An ideal weight calculator that compares the Devine, Robinson, Miller and Hamwi formulas with the healthy BMI range for your height.',
      notes: ['The four formulas were made for medicine doses, not as goals. Each is a base weight plus an amount per inch above 5 feet.', 'The healthy range is a BMI from 18.5 to 24.9.', 'None of them knows your build, muscle or age.'],
      example: 'Man, 175 cm\nDevine 70.5 kg, healthy range 56.7 to 76.3 kg',
      faq: [
        ['Which formula is best?', 'None is a target. The BMI range is backed by health data; the formulas are mainly used to work out doses.'],
        ['Why do the results differ?', 'They were fitted to different groups of people, decades apart.'],
        ['Is there one ideal weight?', 'No. A healthy range for one height spans about 20 kg.'],
      ],
    },
  },
  'waist-to-hip-ratio-calculator': {
    fields: [sex, pos('w', 'Waist', 80, { hint: 'Any unit, as long as all three use the same.' }), pos('h', 'Hips', 100), pos('t', 'Height', 175, { optional: true })],
    run: ({ n, s }) => {
      const r = n.w / n.h;
      const rh = n.w / n.t;
      if (!Number.isFinite(r) || (!nan(rh) && !Number.isFinite(rh))) throw new Error('Check the measurements. One of them is far too large or small.');
      const cut = s.sex === 'm' ? 0.9 : 0.85;
      return { rows: [['Waist-to-hip ratio', fix(r, 3)], ['WHO assessment', r >= cut ? 'Substantially increased risk' : 'Below the risk threshold'], ['Threshold', cut], ...(nan(rh) ? [] : ([['Waist-to-height ratio', fix(rh, 3)], ['Assessment', rh < 0.4 ? 'Low' : rh < 0.5 ? 'Healthy' : rh < 0.6 ? 'Increased risk' : 'High risk']] as [string, Cell][]))], note: NOTE };
    },
    about: {
      intro: 'A waist-to-hip ratio calculator with the WHO risk thresholds for men and women, plus the waist-to-height ratio when you enter your height.',
      notes: ['Fat around the organs raises the risk of heart disease and diabetes more than fat on hips and thighs, which is what the ratio picks up.', 'The WHO sets the threshold at 0.90 for men and 0.85 for women.', 'Waist-to-height below 0.5 is a simple rule for everyone: keep your waist under half your height.'],
      example: 'Waist 80, hips 100, height 175\n0.8 and 0.457',
      faq: [
        ['Where exactly do I measure?', 'Waist halfway between the lowest rib and the top of the hip bone, hips at the widest point. Breathe out normally first.'],
        ['Is it better than BMI?', 'It adds what BMI misses, the place where fat sits. The two together say more than either alone.'],
        ['Can I lower my ratio?', 'You cannot choose where fat goes, but general weight loss and exercise reduce belly fat first in most people.'],
      ],
    },
  },
  'lean-body-mass-calculator': {
    fields: [units, sex, ...weight, ...height],
    run: ({ n, s }) => {
      const [kg, cm, male] = [kgOf(n, s), cmOf(n, s), s.sex === 'm'];
      const boer = male ? 0.407 * kg + 0.267 * cm - 19.2 : 0.252 * kg + 0.473 * cm - 48.3;
      const james = male ? 1.1 * kg - 128 * (kg / cm) ** 2 : 1.07 * kg - 148 * (kg / cm) ** 2;
      const hume = male ? 0.3281 * kg + 0.33929 * cm - 29.5336 : 0.29569 * kg + 0.41813 * cm - 43.2933;
      if (!(boer > 0 && boer < kg)) throw new Error('Those measurements are outside what the formulas can handle.');
      return { rows: [['Lean body mass (Boer)', shown(boer, s)], ['Fat mass from it', shown(kg - boer, s)], ['Body fat from it', pc(((kg - boer) / kg) * 100)], ['James formula', james > 0 ? shown(james, s) : 'Not valid at this weight'], ['Hume formula', hume > 0 ? shown(hume, s) : 'Not valid at this size']], note: NOTE };
    },
    about: {
      intro: 'A lean body mass calculator that estimates your weight without fat from sex, height and weight, using the Boer, James and Hume formulas.',
      notes: ['Lean mass is everything except fat: muscle, bone, organs and water.', 'The Boer formula is the most widely used today. James breaks down at very high weights.', 'With a measured body fat percentage, weight × (1 − fat) is more accurate than any of these.'],
      example: 'Man, 70 kg, 175 cm\n56.0 kg (Boer)',
      faq: [
        ['Is lean mass the same as muscle mass?', 'No. Muscle is only about half of it. The rest is mostly organs, bone and water.'],
        ['What is it used for?', 'Doses of some medicines, the Katch–McArdle calorie formula, and protein targets.'],
        ['How do I know if I am gaining muscle?', 'If your weight rises while your waist stays the same, most of the gain is lean.'],
      ],
    },
  },
  'body-surface-area-calculator': {
    fields: [units, ...weight, ...height],
    run: ({ n, s }) => {
      const [kg, cm] = [kgOf(n, s), cmOf(n, s)];
      return { rows: [['Mosteller', unit(Math.sqrt((kg * cm) / 3600), 'm²', 3)], ['Du Bois', unit(0.007184 * kg ** 0.425 * cm ** 0.725, 'm²', 3)], ['Haycock', unit(0.024265 * kg ** 0.5378 * cm ** 0.3964, 'm²', 3)], ['Gehan and George', unit(0.0235 * kg ** 0.51456 * cm ** 0.42246, 'm²', 3)]], note: NOTE };
    },
    about: {
      intro: 'A body surface area calculator that compares the Mosteller, Du Bois, Haycock and Gehan–George formulas for a height and weight.',
      notes: ['Mosteller, √(height × weight ÷ 3600), is the simplest and the most used in hospitals.', 'Haycock was made with children in mind.', 'Doses must always be worked out and checked by medical staff.'],
      example: '70 kg, 175 cm\n1.845 m² (Mosteller), 1.848 m² (Du Bois)',
      faq: [
        ['What is body surface area used for?', 'Some medicines, above all in chemotherapy, are dosed per square metre, and heart output is compared per square metre.'],
        ['What is a normal value?', 'About 1.9 m² for men and 1.6 m² for women. 1.73 m² is the traditional reference in kidney tests.'],
        ['Which formula should I report?', 'The one your hospital or study protocol names. They differ by a few per cent.'],
      ],
    },
  },
  'water-intake-calculator': {
    fields: [units, ...weight, num('ex', 'Exercise a day (minutes)', 30, { min: 0, max: 1440 }), select('hot', 'Climate', [['0', 'Mild'], ['0.5', 'Hot or humid']]), select('ml', 'Per kilogram', [['35', '35 ml (usual)'], ['30', '30 ml (over 55)'], ['40', '40 ml (very active)']])],
    run: ({ n, s }) => {
      const l = (kgOf(n, s) * Number(s.ml)) / 1000 + (n.ex / 60) * 0.7 + Number(s.hot);
      return { rows: [['Total water a day', unit(l, 'litres', 1)], ['From drinks', unit(l * 0.8, 'litres', 1)], ['Glasses of 250 ml', Math.round((l * 0.8) / 0.25)], ['In US fluid ounces', unit((l * 1000) / 29.5735295625, 'fl oz', 0)]], note: 'A rough guide. Thirst and pale yellow urine are better signs, and some heart and kidney conditions need less water.' };
    },
    about: {
      intro: 'A water intake calculator that estimates how much you need a day from your weight, exercise and climate, in litres, glasses and fluid ounces.',
      notes: ['It takes 30 to 40 ml per kilogram of body weight, about 0.7 litres for each hour of exercise, and half a litre more in hot weather.', 'About a fifth of the water usually comes from food, so the amount to drink is lower than the total.', 'Coffee and tea count too.'],
      example: '70 kg, 30 minutes of exercise\n2.8 litres in total, 2.2 from drinks',
      faq: [
        ['Do I really need eight glasses a day?', 'There is no evidence for that exact number. European guidance is about 2 litres in total for women and 2.5 for men, including food.'],
        ['Can I drink too much?', 'Yes. Several litres within a few hours can dilute the salt in your blood dangerously. Spread it over the day.'],
        ['Does coffee dehydrate?', 'Not in normal amounts. Its water more than makes up for the mild diuretic effect.'],
      ],
    },
  },
  'heart-rate-zone-calculator': {
    fields: [num('age', 'Age (years)', 35, { min: 10, max: 100 }), num('rest', 'Resting heart rate (bpm)', 60, { min: 25, max: 120 }), num('max', 'Measured maximum (bpm)', '', { optional: true, min: 100, max: 240, hint: 'Leave blank to estimate it from age.' }), select('f', 'Method', [['k', 'Karvonen (uses resting rate)'], ['p', 'Share of maximum']])],
    run: ({ n, s }) => {
      const max = nan(n.max) ? 208 - 0.7 * n.age : n.max;
      if (max <= n.rest) throw new Error('The maximum heart rate must be above the resting rate.');
      const at = (p: number) => Math.round(s.f === 'k' ? n.rest + (max - n.rest) * p : max * p);
      const z: [string, string, number][] = [['1 Very light', 'Warm-up, recovery', 0.5], ['2 Light', 'Endurance, fat burning', 0.6], ['3 Moderate', 'Aerobic fitness', 0.7], ['4 Hard', 'Threshold, race pace', 0.8], ['5 Maximum', 'Short intervals', 0.9]];
      return { rows: [['Maximum heart rate', unit(Math.round(max), 'bpm')], ['Heart rate reserve', unit(Math.round(max - n.rest), 'bpm')], ['By the older 220 − age rule', unit(Math.round(220 - n.age), 'bpm')]], table: { caption: 'Training zones', head: ['Zone', 'From (bpm)', 'To (bpm)', 'Good for'], rows: z.map(([l, u, p]) => [l, at(p), at(p + 0.1), u]) }, note: NOTE };
    },
    about: {
      seo: 'Heart Rate Zone Calculator (Karvonen)',
      intro: 'A heart rate zone calculator that gives your five training zones from age and resting pulse, using the Karvonen method or a share of maximum.',
      notes: ['Maximum heart rate is estimated as 208 − 0.7 × age, which fits adults better than 220 − age.', 'Karvonen: target = resting + share × (maximum − resting).', 'The true maximum varies by 10 beats or more between people of the same age. A test with a coach or doctor is the only way to know yours.'],
      example: 'Age 35, resting 60\nMaximum 184, zone 2 from 134 to 146 bpm',
      faq: [
        ['What is zone 2 training?', 'Steady exercise at 60 to 70%, easy enough to talk in full sentences. It builds endurance and makes up most of the training of long-distance athletes.'],
        ['How do I measure my resting heart rate?', 'Count your pulse for 60 seconds in the morning before getting up, on several days, and take the average.'],
        ['Which zone burns most fat?', 'A larger share comes from fat in zone 2, but harder exercise burns more in total. For weight, total energy matters.'],
      ],
    },
  },
  'running-pace-calculator': {
    fields: [select('mode', 'Work out', [['pace', 'Pace from distance and time'], ['time', 'Time from distance and pace']]), select('d', 'Distance', RACES), pos('km', 'Distance (km)', 8, { max: 10000, when: (r) => r.d === 'custom' }), ...time.map((f) => ({ ...f, when: (r: Record<string, string>) => r.mode === 'pace' })), num('pm', 'Pace, minutes', 5, { min: 0, max: 1000, int: true, when: (r) => r.mode === 'time' }), num('ps', 'Pace, seconds', 0, { min: 0, max: 59.99, when: (r) => r.mode === 'time' }), select('pu', 'Pace per', [['1000', 'Kilometre'], ['1609.344', 'Mile']], undefined, { when: (r) => r.mode === 'time' })],
    run: ({ n, s }) => {
      const m = s.d === 'custom' ? n.km * 1000 : Number(s.d);
      const pace = n.pm * 60 + n.ps;
      if (s.mode === 'time' && !(pace > 0)) throw new Error('Enter a pace greater than zero.');
      const t = s.mode === 'pace' ? seconds(n) : (pace / Number(s.pu)) * m;
      const per = t / m;
      const v = 3.6 / per;
      if (v > 1000) throw new Error('That would be faster than 1,000 km/h. Check the time and distance.');
      const splits = Math.min(50, Math.ceil(m / 1000 - 1e-9));
      return { rows: [['Pace', `${clock(per * 1000)} per km`], ['Pace per mile', `${clock(per * 1609.344)} per mile`], ['Time', clock(t)], ['Speed', unit(v, 'km/h', 2)], ['Speed in mph', unit(v / 1.609344, 'mph', 2)], ['400 m lap', clock(per * 400)]], table: { caption: 'Even splits', head: ['Distance (km)', 'Time'], rows: Array.from({ length: splits }, (_, i) => { const at = Math.min((i + 1) * 1000, m); return [fix(at / 1000, 4), clock(per * at)]; }) } };
    },
    about: {
      seo: 'Running Pace Calculator with Kilometre Splits',
      intro: 'A running pace calculator that gives your pace per kilometre and mile, speed and even splits, or the finish time for a pace you want to hold.',
      notes: ['Pace is time divided by distance; speed is the reverse.', 'The splits assume an even pace, which is the most efficient way to run most races.', 'Seconds are rounded for display only; the calculation keeps the fractions.'],
      example: '5 km in 25:00\n5:00 per km, 8:03 per mile, 12 km/h',
      faq: [
        ['What pace do I need for a sub-4-hour marathon?', '5:41 per kilometre, or 9:09 per mile, held for the full 42.195 km.'],
        ['How do I convert pace to speed?', 'Divide 60 by the pace in minutes per kilometre. 5:00 per km is 12 km/h.'],
        ['Why does my watch show another pace?', 'GPS adds up small errors and you rarely run the shortest line, so the watch usually measures more than the official distance.'],
      ],
    },
  },
  'race-time-predictor': {
    fields: [select('d', 'Race you have run', RACES), pos('km', 'Distance (km)', 8, { max: 1000, when: (r) => r.d === 'custom' }), ...time, num('e', 'Fatigue factor', 1.06, { min: 1, max: 1.3, hint: '1.06 for trained runners, up to 1.15 with little endurance.' })],
    run: ({ n, s }) => {
      const m = s.d === 'custom' ? n.km * 1000 : Number(s.d);
      const t = seconds(n);
      const list: [string, number][] = [['1500 m', 1500], ['1 mile', 1609.344], ['3 km', 3000], ['5 km', 5000], ['10 km', 10000], ['15 km', 15000], ['10 miles', 16093.44], ['Half marathon', 21097.5], ['Marathon', 42195], ['50 km', 50000]];
      return { rows: [['Based on', `${fix(m / 1000, 4)} km in ${clock(t)}`]], table: { caption: 'Predicted times', head: ['Race', 'Time', 'Pace per km', 'Pace per mile'], rows: list.map(([l, x]) => { const p = t * (x / m) ** n.e; return [l, clock(p), clock((p / x) * 1000), clock((p / x) * 1609.344)]; }) } };
    },
    about: {
      seo: 'Race Time Predictor: 5K to Marathon',
      intro: 'A race time predictor that uses one recent result to estimate your times from 1,500 metres to 50 kilometres with the Riegel formula.',
      notes: ['Riegel: time₂ = time₁ × (distance₂ ÷ distance₁)^1.06.', 'It works best between about 3.5 minutes and 4 hours of running, and between similar distances.', 'A marathon predicted from a 5 km race assumes that you have done the long runs. Raise the factor if you have not.'],
      example: '5 km in 25:00\n10 km in 52:07, marathon in 3:59:47',
      faq: [
        ['How accurate is it?', 'Usually within a few per cent for neighbouring distances. The marathon is often slower than predicted for people who train less than 60 km a week.'],
        ['What does the factor 1.06 mean?', 'Doubling the distance makes you about 4% slower per kilometre.'],
        ['Can I use a training run?', 'Only if you ran it as hard as a race. An easy run predicts times that are too slow.'],
      ],
    },
  },
  'vo2-max-calculator': {
    fields: [select('way', 'Test', [['cooper', 'Cooper test (12 minutes)'], ['race', 'Race result'], ['rest', 'Resting heart rate']]), pos('d', 'Distance in 12 minutes (m)', 2400, { max: 6000, when: (r) => r.way === 'cooper' }), select('rd', 'Race', RACES.filter(([v]) => v !== 'custom'), undefined, { when: (r) => r.way === 'race' }), ...time.map((f) => ({ ...f, when: (r: Record<string, string>) => r.way === 'race' })), num('age', 'Age (years)', 35, { min: 10, max: 100, when: (r) => r.way === 'rest' }), num('rest', 'Resting heart rate (bpm)', 60, { min: 25, max: 120, when: (r) => r.way === 'rest' })],
    run: ({ n, s }) => {
      let v: number;
      if (s.way === 'cooper') v = (n.d - 504.9) / 44.73;
      else if (s.way === 'rest') v = (15.3 * (208 - 0.7 * n.age)) / n.rest;
      else {
        const t = seconds(n) / 60;
        const x = Number(s.rd) / t;
        const share = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
        v = (-4.6 + 0.182258 * x + 0.000104 * x * x) / share;
      }
      if (!(v >= 5 && v <= 100)) throw new Error('That gives a value outside 5 to 100 ml/kg/min. Check the distance and time.');
      return { rows: [[s.way === 'race' ? 'VDOT (VO₂ max from racing)' : 'VO₂ max', unit(v, 'ml/kg/min', 1)], ['In METs', unit(v / 3.5, 'MET', 1)]], note: NOTE };
    },
    about: {
      seo: 'VO2 Max Calculator: Cooper Test or Race Time',
      intro: 'A VO₂ max calculator that estimates aerobic fitness from a 12-minute Cooper test, a race result or your resting heart rate, without a laboratory.',
      notes: ['Cooper: (metres − 504.9) ÷ 44.73.', 'Race results use the formula by Daniels and Gilbert, known as VDOT.', 'The resting heart rate method, 15.3 × maximum ÷ resting rate, is the roughest of the three.'],
      example: '2,400 m in 12 minutes\n42.4 ml/kg/min',
      faq: [
        ['What is a good VO₂ max?', 'For people around 35, about 40 for men and 35 for women is average to good. Elite endurance athletes reach 70 to 85.'],
        ['How can I improve it?', 'Intervals of 3 to 5 minutes at a hard effort, once or twice a week, on top of regular easy training.'],
        ['Is it safe to do the Cooper test?', 'It is an all-out effort. Skip it if you are untrained, unwell or have a heart condition.'],
      ],
    },
  },
  'one-rep-max-calculator': {
    fields: [pos('w', 'Weight lifted', 80, { max: 2000, hint: 'In kg or lb; the result has the same unit.' }), num('r', 'Repetitions', 5, { min: 1, max: 20, int: true })],
    run: ({ n: { w, r } }) => {
      const f: [string, number][] = r === 1 ? [['Epley', w], ['Brzycki', w], ['Lombardi', w]] : [['Epley', w * (1 + r / 30)], ['Brzycki', (w * 36) / (37 - r)], ['Lombardi', w * r ** 0.1]];
      const avg = f.reduce((a, [, v]) => a + v, 0) / 3;
      const reps = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15];
      return { rows: [['Estimated one-rep max', fix(avg, 1)], ...f.map(([l, v]): [string, Cell] => [l, fix(v, 1)])], table: { caption: 'Working weights', head: ['Repetitions', 'Weight', 'Share of max'], rows: reps.map((k) => { const x = k === 1 ? avg : avg / (1 + k / 30); return [k, fix(x, 1), `${fix((x / avg) * 100, 0)}%`]; }) }, note: r > 10 ? 'Above 10 repetitions the estimate becomes unreliable.' : undefined };
    },
    about: {
      seo: 'One Rep Max Calculator (1RM)',
      intro: 'A one rep max calculator that estimates the most you can lift once from a set you have done, and gives working weights for 1 to 15 repetitions.',
      notes: ['Epley is weight × (1 + reps ÷ 30), Brzycki weight × 36 ÷ (37 − reps), and Lombardi weight × reps^0.1. The result is their average.', 'Best from sets of 2 to 6 taken close to failure.', 'The table of working weights uses the Epley formula.'],
      example: '80 kg for 5 repetitions\nAbout 92.4 kg',
      faq: [
        ['Is it safer than testing a real maximum?', 'Yes. A heavy set of five strains joints and technique less than a single all-out attempt.'],
        ['Which formula is the most accurate?', 'They agree within a few per cent up to 10 repetitions. Brzycki tends to be lower and Epley higher.'],
        ['Does it work for every exercise?', 'It was made for bench press, squat and deadlift. For small muscles the estimate is less reliable.'],
      ],
    },
  },
  'calories-burned-calculator': {
    fields: [units, ...weight, select('met', 'Activity', [['3.5', 'Walking, 5 km/h'], ['4.3', 'Walking briskly, 5.6 km/h'], ['8.3', 'Running, 8 km/h'], ['9.8', 'Running, 9.7 km/h'], ['11.8', 'Running, 12.9 km/h'], ['6.8', 'Cycling, 16 to 19 km/h'], ['8', 'Cycling, 19 to 22 km/h'], ['5.8', 'Swimming laps, easy'], ['9.8|s', 'Swimming laps, hard'], ['3.5|w', 'Weight training, light'], ['6', 'Weight training, hard'], ['2.5', 'Yoga'], ['8|h', 'HIIT or circuit training'], ['11', 'Skipping rope'], ['5.3', 'Hiking'], ['7', 'Football, casual'], ['7.3', 'Tennis, singles'], ['3.3', 'Housework'], ['1.3', 'Sitting'], ['custom', 'Other: enter the MET']]), num('x', 'MET value', 5, { min: 0.9, max: 25, when: (r) => r.met === 'custom' }), num('min', 'Duration (minutes)', 45, { gt: 0, max: 1440 })],
    run: ({ n, s }) => {
      const met = s.met === 'custom' ? n.x : parseFloat(s.met);
      const kg = kgOf(n, s);
      const total = (met * kg * n.min) / 60;
      return { rows: [['Calories burned', kcal(total)], ['Above resting', kcal(Math.max(0, ((met - 1) * kg * n.min) / 60))], ['Per hour', kcal(met * kg)], ['MET', met]], note: 'An estimate from averages. Fitness watches and gym machines often show more.' };
    },
    about: {
      intro: 'A calories burned calculator for walking, running, cycling, swimming, weights and more, based on MET values, your weight and the time you spent.',
      notes: ['kcal = MET × weight in kg × hours. One MET is the energy used sitting still.', 'MET values are from the Compendium of Physical Activities.', '“Above resting” leaves out what you would have burned anyway, which is the honest figure for a calorie budget.'],
      example: '70 kg walking at 5 km/h for 45 minutes\n184 kcal',
      faq: [
        ['How many calories does running burn?', 'About 1 kcal per kilogram per kilometre, almost whatever the speed. 70 kg over 5 km is about 350 kcal.'],
        ['Do I burn calories after exercise?', 'A little. After hard intervals perhaps 5 to 15% extra, much less than is often claimed.'],
        ['Why does a heavier person burn more?', 'Moving more mass takes more energy, so calories scale with body weight.'],
      ],
    },
  },
  'steps-to-distance-calculator': {
    fields: [units, sex, ...height, ...weight, num('st', 'Steps', 10000, { min: 1, max: 1000000, int: true }), num('len', 'Step length (cm)', '', { optional: true, min: 20, max: 200, hint: 'Leave blank to estimate it from height.' })],
    run: ({ n, s }) => {
      const step = nan(n.len) ? cmOf(n, s) * (s.sex === 'm' ? 0.415 : 0.413) : n.len;
      const km = (n.st * step) / 100000;
      return { rows: [['Distance', unit(km, 'km', 2)], ['In miles', unit(km / 1.609344, 'miles', 2)], ['Step length', unit(step, 'cm', 1)], ['Time at 5 km/h', clock((km / 5) * 3600)], ['Calories, about', kcal((3.5 * kgOf(n, s) * km) / 5)], ['Steps for 1 km', Math.round(100000 / step)], ['Steps for 1 mile', Math.round(160934.4 / step)]] };
    },
    about: {
      seo: 'Steps to Distance Calculator: Steps to km and Miles',
      intro: 'A steps to distance calculator that turns a step count into kilometres, miles, walking time and calories, using your height or measured step length.',
      notes: ['Step length is estimated as 41.5% of height for men and 41.3% for women.', 'To measure yours, walk 20 steps, divide the distance by 20 and enter it.', 'Running steps are longer, so enter a measured length for runs.'],
      example: '10,000 steps at 175 cm\n7.26 km, 4.51 miles',
      faq: [
        ['How far is 10,000 steps?', 'Between 6.5 and 8 km for most adults, about an hour and a half of walking.'],
        ['Do I need 10,000 steps a day?', 'The number came from a Japanese pedometer advert in 1965. Studies see most of the benefit by about 7,000 to 8,000.'],
        ['Is a step the same as a stride?', 'No. A stride is two steps, from one foot landing to the same foot landing again.'],
      ],
    },
  },
  'due-date-calculator': {
    fields: [select('m', 'Count from', [['lmp', 'First day of the last period'], ['con', 'Conception date'], ['ivf5', 'IVF transfer, 5-day embryo'], ['ivf3', 'IVF transfer, 3-day embryo']]), date('d', 'Date', '2026-01-10'), num('cyc', 'Cycle length (days)', 28, { min: 20, max: 45, int: true, when: (r) => r.m === 'lmp' }), date('on', 'Show progress on', '2026-05-01', { optional: true })],
    run: ({ n, s }) => {
      const back = { lmp: 28 - n.cyc, con: 14, ivf5: 19, ivf3: 17 }[s.m]!;
      const lmp = plus(utc(s.d), -back);
      const due = plus(lmp, 280);
      const rows: [string, Cell][] = [['Due date', day(due)], ['Conception, about', day(plus(lmp, 14))], ['End of first trimester', day(plus(lmp, 97))], ['Viability, 24 weeks', day(plus(lmp, 168))], ['Third trimester starts', day(plus(lmp, 196))], ['Full term from', day(plus(lmp, 273))]];
      if (s.on) {
        const g = Math.round((utc(s.on).getTime() - lmp.getTime()) / DAY);
        if (g >= 0 && g <= 308) rows.push(['Pregnant on that date', gestation(g)], ['Days to go', Math.max(0, 280 - g)]);
      }
      return { rows, note: 'Only about 1 in 20 babies arrive on the due date. An early ultrasound scan gives the most reliable date.' };
    },
    about: {
      seo: 'Due Date Calculator: Period, Conception or IVF',
      intro: 'A due date calculator that counts from your last period, conception or IVF transfer, and shows trimester dates and how many weeks along you are.',
      notes: ['Pregnancy is counted as 280 days from the first day of the last period (Naegele’s rule), shifted for cycles that are not 28 days.', 'Conception is taken as 14 days after the start of the period, and an IVF transfer as day 5 or day 3 after that.', 'The dates you enter stay on your device.'],
      example: 'Last period 10 January 2026\nDue 17 October 2026',
      faq: [
        ['How accurate is a due date?', 'Most babies come within two weeks either side. Think of it as the middle of a five-week window.'],
        ['Why does pregnancy count from before conception?', 'The start of the last period is a date most people know. The baby is therefore about two weeks younger than the pregnancy.'],
        ['My cycle is not 28 days. Does it matter?', 'Yes. Ovulation comes about 14 days before the next period, so a 35-day cycle moves the due date a week later.'],
      ],
    },
  },
  'ovulation-calculator': {
    fields: [date('d', 'First day of the last period', '2026-03-01'), num('cyc', 'Cycle length (days)', 28, { min: 20, max: 45, int: true }), num('lut', 'Luteal phase (days)', 14, { min: 9, max: 17, int: true, hint: 'From ovulation to the next period. 14 is typical.' })],
    run: ({ n, s }) => {
      const start = utc(s.d);
      const at = (k: number) => {
        const next = plus(start, n.cyc * (k + 1));
        const ov = plus(next, -n.lut);
        return [day(plus(ov, -5)), day(ov), day(next)];
      };
      const [from, ov, next] = at(0);
      return { rows: [['Ovulation, about', ov], ['Fertile days start', from], ['Fertile days end', ov], ['Next period', next], ['Earliest useful pregnancy test', next]], table: { caption: 'Next six cycles', head: ['Fertile from', 'Ovulation', 'Next period'], rows: Array.from({ length: 6 }, (_, k) => at(k)) }, note: 'An estimate for regular cycles. Do not rely on it to prevent pregnancy.' };
    },
    about: {
      seo: 'Ovulation Calculator with Fertile Window',
      intro: 'An ovulation calculator that estimates your fertile days, ovulation and next period for six cycles ahead, without an account or an upload.',
      notes: ['Ovulation is taken as 14 days before the next period, not after the last one.', 'Sperm live up to five days, so the fertile window is the five days before ovulation and the day itself.', 'Stress, illness and travel shift ovulation. Test strips or temperature charts are more precise.'],
      example: 'Period on 1 March, 28-day cycle\nOvulation 15 March, fertile 10 to 15 March',
      faq: [
        ['When am I most fertile?', 'On the two days before ovulation and on the day itself.'],
        ['Is my data private?', 'Yes. The dates are worked out on your device and are never sent or stored.'],
        ['Can I use it as contraception?', 'No. Even regular cycles vary by several days, so the calendar method fails often.'],
      ],
    },
  },
  'sleep-calculator': {
    fields: [select('m', 'I want to', [['wake', 'Wake up at'], ['bed', 'Go to bed at']]), { k: 't', label: 'Time', type: 'time', value: '07:00' }, num('fall', 'Time to fall asleep (minutes)', 15, { min: 0, max: 180 }), num('cyc', 'Cycle length (minutes)', 90, { min: 60, max: 120 })],
    run: ({ n, s }) => {
      const [h, m] = s.t.split(':').map(Number);
      const at = h * 60 + m;
      const show = (x: number) => {
        const v = ((Math.round(x) % 1440) + 1440) % 1440;
        return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
      };
      const rows = [6, 5, 4, 3].map((k) => {
        const d = k * n.cyc;
        return [show(s.m === 'wake' ? at - d - n.fall : at + d + n.fall), k, `${Math.floor(d / 60)} h ${Math.round(d % 60)} min`];
      });
      return { rows: [[s.m === 'wake' ? 'Go to bed at' : 'Wake up at', `${rows[1][0]} or ${rows[0][0]}`]], table: { caption: s.m === 'wake' ? 'Bedtimes' : 'Wake-up times', head: [s.m === 'wake' ? 'Bedtime' : 'Wake up', 'Cycles', 'Asleep for'], rows } };
    },
    about: {
      seo: 'Sleep Calculator: Bedtime and Wake-up Times',
      intro: 'A sleep calculator that works out when to go to bed or wake up so that you get whole 90-minute sleep cycles, including time to fall asleep.',
      notes: ['One cycle lasts about 90 minutes, and waking at the end of one tends to feel easier.', 'Five or six cycles, 7.5 to 9 hours, suit most adults.', 'Cycles really vary from 70 to 120 minutes, so treat the times as a guide. Enough sleep matters more than perfect timing.'],
      example: 'Wake at 07:00\nBed at 23:15 or 21:45',
      faq: [
        ['How much sleep do I need?', 'Adults 7 to 9 hours, teenagers 8 to 10, school children 9 to 12.'],
        ['Why do I feel groggy after sleeping longer?', 'You may have woken from deep sleep. It usually passes within half an hour.'],
        ['How long does it take to fall asleep?', '10 to 20 minutes is normal. Regularly over 30 minutes can be a sign of insomnia.'],
      ],
    },
  },
  'blood-sugar-converter': {
    fields: [select('m', 'Convert', [['mg', 'mg/dL to mmol/L'], ['mmol', 'mmol/L to mg/dL'], ['a1c', 'HbA1c (%) to average glucose'], ['ifcc', 'HbA1c (mmol/mol) to %']]), num('v', 'Value', 100, { gt: 0, max: 5000 })],
    run: ({ n, s }) => {
      const K = 18.0156;
      if (s.m === 'mg' || s.m === 'mmol') {
        const mg = s.m === 'mg' ? n.v : n.v * K;
        return { rows: [['mmol/L', fix(mg / K, 2)], ['mg/dL', fix(mg, 1)], ['HbA1c at that average', { show: `${fix((mg + 46.7) / 28.7, 1)}%`, copy: String(fix((mg + 46.7) / 28.7, 1)) }]], note: NOTE };
      }
      const a = s.m === 'a1c' ? n.v : 0.09148 * n.v + 2.152;
      if (a < 3 || a > 20) throw new Error(s.m === 'a1c' ? 'Enter an HbA1c from 3 to 20%.' : 'Enter an HbA1c from 10 to 195 mmol/mol.');
      const mg = 28.7 * a - 46.7;
      return { rows: [['HbA1c', { show: `${fix(a, 1)}%`, copy: String(fix(a, 1)) }], ['HbA1c (IFCC)', unit((a - 2.152) / 0.09148, 'mmol/mol', 0)], ['Average glucose', unit(mg, 'mg/dL', 0)], ['Average glucose (SI)', unit(mg / K, 'mmol/L', 1)]], note: NOTE };
    },
    about: {
      seo: 'Blood Sugar Converter: mg/dL, mmol/L and HbA1c',
      intro: 'A blood sugar converter between mg/dL and mmol/L that also turns HbA1c into an average glucose level and between its two units.',
      notes: ['1 mmol/L of glucose is 18.0156 mg/dL.', 'Average glucose in mg/dL = 28.7 × HbA1c − 46.7, from the ADAG study.', 'HbA1c reflects about three months. Anaemia, pregnancy and kidney disease can distort it.'],
      example: '100 mg/dL is 5.55 mmol/L\nHbA1c 7% is 53 mmol/mol, average 154 mg/dL',
      faq: [
        ['Which countries use which unit?', 'The US, Germany, India, Japan and much of southern Europe use mg/dL. The UK, Canada, Australia and Scandinavia use mmol/L.'],
        ['What is a normal fasting level?', 'Below 100 mg/dL (5.6 mmol/L) by American guidance. 126 mg/dL (7.0 mmol/L) or more on two occasions points to diabetes.'],
        ['Can I use it to dose insulin?', 'No. Follow the plan agreed with your care team and the unit shown on your own meter.'],
      ],
    },
  },
  'cholesterol-calculator': {
    fields: [select('u', 'Unit', [['mg', 'mg/dL'], ['mmol', 'mmol/L']]), num('t', 'Total cholesterol', 200, { gt: 0 }), num('h', 'HDL', 50, { gt: 0 }), num('g', 'Triglycerides', 150, { gt: 0 })],
    run: ({ n, s }) => {
      const [kc, kt] = s.u === 'mg' ? [1, 1] : [38.67, 88.57];
      const [t, h, g] = [n.t * kc, n.h * kc, n.g * kt];
      if (t > 2000 || g > 10000) throw new Error('Those values are too high. Check that the unit is right.');
      if (h >= t) throw new Error('HDL is part of total cholesterol, so it must be the smaller number.');
      const both = (mg: number, k = 38.67): Cell => ({ show: `${fix(mg, 0)} mg/dL (${fix(mg / k, 2)} mmol/L)`, copy: String(s.u === 'mg' ? fix(mg, 0) : fix(mg / k, 2)) });
      const fried = t - h - g / 5;
      const non = t - h;
      const samp = t / 0.948 - h / 0.971 - (g / 8.56 + (g * non) / 2140 - (g * g) / 16100) - 9.44;
      return { rows: [['LDL (Friedewald)', g >= 400 ? 'Not valid with triglycerides this high' : fried > 0 ? both(fried) : 'Not valid for these values'], ['LDL (Sampson–NIH)', g > 800 || samp <= 0 ? 'Not valid for these values' : both(samp)], ['Non-HDL cholesterol', both(non)], ['Total to HDL ratio', fix(t / h, 2)], ['Triglycerides to HDL ratio (mg/dL)', fix(g / h, 2)]], note: NOTE };
    },
    about: {
      seo: 'LDL Cholesterol Calculator and Unit Converter',
      intro: 'A cholesterol calculator that works out LDL from total cholesterol, HDL and triglycerides with two formulas, plus non-HDL and the usual ratios.',
      notes: ['Friedewald: LDL = total − HDL − triglycerides ÷ 5, in mg/dL. It fails above 400 mg/dL of triglycerides.', 'The Sampson–NIH equation of 2020 stays accurate up to 800 mg/dL.', '1 mmol/L is 38.67 mg/dL for cholesterol and 88.57 mg/dL for triglycerides.'],
      example: 'Total 200, HDL 50, triglycerides 150 mg/dL\nLDL 120 mg/dL',
      faq: [
        ['What LDL should I aim for?', 'It depends on your overall risk. Below 100 mg/dL is a common goal, and below 70 or 55 after a heart attack. Ask your doctor.'],
        ['Why is my lab result different?', 'Some labs measure LDL directly or use another formula. Results also change with what you ate if you did not fast.'],
        ['What is non-HDL cholesterol?', 'Everything except the “good” HDL. It needs no fasting and predicts risk at least as well as LDL.'],
      ],
    },
  },
  'plate-calculator': {
    fields: [select('u', 'Plates', [['kg', 'Kilograms'], ['lb', 'Pounds']]), pos('w', 'Total weight', 102.5, { max: 2000 }), num('bar', 'Bar weight', 20, { min: 0, max: 100, hint: 'Usually 20 kg or 45 lb.' })],
    run: ({ n, s }) => {
      if (n.w < n.bar) throw new Error('The total must be at least the weight of the bar.');
      const sizes = s.u === 'kg' ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5];
      let left = (n.w - n.bar) / 2;
      const rows: Cell[][] = [];
      let on = 0;
      for (const p of sizes) {
        const k = Math.floor(left / p + 1e-9);
        if (k) rows.push([`${plainNumber(p)} ${s.u}`, k]);
        left -= k * p;
        on += k * p;
      }
      const got = n.bar + 2 * on;
      return { rows: [['Each side', rows.length ? rows.map(([p, k]) => `${k} × ${p}`).join(' + ') : 'Only the bar'], ['Weight on the bar', unit(got, s.u)], ['Weight per side', unit(on, s.u)]], table: rows.length ? { caption: 'Plates on each side', head: ['Plate', 'Number'], rows } : undefined, note: n.w - got > 1e-6 ? `The nearest you can load without going over is ${showNumber(fix(got, 2))} ${s.u}.` : undefined };
    },
    about: {
      seo: 'Barbell Plate Calculator: kg and lb',
      intro: 'A barbell plate calculator that tells you which plates to put on each side for a total weight, in kilograms or pounds and for any bar.',
      notes: ['The bar is subtracted first and the rest is split evenly between the two sides.', 'Kilogram plates are 25, 20, 15, 10, 5, 2.5 and 1.25; pound plates 45, 35, 25, 10, 5 and 2.5.', 'If the weight cannot be made exactly, the closest lower one is shown.'],
      example: '102.5 kg with a 20 kg bar\n1 × 25 + 1 × 15 + 1 × 1.25 on each side',
      faq: [
        ['How heavy is an Olympic bar?', '20 kg for the men’s bar and 15 kg for the women’s. Bars in US gyms usually weigh 45 lb.'],
        ['Do collars count?', 'Competition collars weigh 2.5 kg each. Add them to the weight of the bar if you use them.'],
        ['Why are both sides loaded equally?', 'An uneven bar tips and strains your back. Load and unload the sides in turn.'],
      ],
    },
  },
  'blood-alcohol-calculator': {
    fields: [units, sex, ...weight, num('ml', 'Volume of one drink (ml)', 330, { min: 1, max: 3000 }), num('abv', 'Alcohol by volume (%)', 5, { min: 0.1, max: 96 }), num('q', 'Number of drinks', 2, { min: 0.1, max: 50 }), num('t', 'Hours since the first drink', 1, { min: 0, max: 72 })],
    run: ({ n, s }) => {
      const g = n.ml * (n.abv / 100) * 0.789 * n.q;
      const peak = g / (kgOf(n, s) * (s.sex === 'm' ? 0.68 : 0.55));
      const now = Math.max(0, peak - 0.15 * n.t);
      return { rows: [['Blood alcohol, about', unit(now, 'g/L (‰)', 2)], ['In percent BAC', { show: `${fix(now / 10, 3)}%`, copy: String(fix(now / 10, 3)) }], ['Pure alcohol', unit(g, 'g', 1)], ['Units of alcohol (UK)', fix(g / 7.89, 1)], ['US standard drinks', fix(g / 14, 1)], ['Back to zero after', unit(Math.max(0, peak / 0.15 - n.t), 'hours', 1)]], note: 'Never use this to decide whether you can drive. Real values can be much higher. If you have been drinking, do not drive.', tone: 'error' };
    },
    about: {
      seo: 'Blood Alcohol Calculator (BAC Estimate)',
      intro: 'A blood alcohol calculator that estimates BAC with the Widmark formula from drinks, weight and time, and how long the alcohol takes to clear.',
      notes: ['Widmark: grams of alcohol ÷ (weight in kg × 0.68 for men or 0.55 for women), less 0.15 g/L for each hour.', 'Food, medicines, illness and habit change the result a lot. People differ by a third or more.', 'It is an illustration, not a breath test, and must not be used to decide whether to drive.'],
      example: 'Man, 70 kg, two 330 ml beers at 5%, one hour\nAbout 0.40 g/L',
      faq: [
        ['Can I speed up getting sober?', 'No. Coffee, cold showers and water do not help. The liver clears roughly one small drink an hour.'],
        ['Can I be over the limit the next morning?', 'Yes. After a heavy evening alcohol can still be in your blood at noon.'],
        ['What is the legal limit?', 'It ranges from zero to 0.8 g/L (0.08%) depending on the country and the driver. Not driving after any drink is the only safe rule.'],
      ],
    },
  },
};

export default specs;
