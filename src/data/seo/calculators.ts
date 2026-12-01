import type { SEODescriptionContent } from './types';

export const calculatorsSeo: Record<string, SEODescriptionContent> = {
  pxRem: {
    title: 'PX to REM Converter',
    seo: 'PX to REM Converter: px, rem, em and pt | XUtil',
    body: `A px to rem converter that turns pixels into rem, em and points and back again, using a base font size you choose, with a table of common sizes.

## How to use

1. Leave the base font size at 16, the browser default, or change it to match the \`font-size\` set on your \`html\` element.
2. Type in any of the four fields: pixels, rem, em or points. The other three update as you type.
3. Copy a value with its unit from the button above each field, or take one from the common sizes table, which follows the base.

## What it does

- Divides pixels by the base to get rem, and multiplies to go back: 24px at a base of 16 is 1.5rem.
- Converts points with the fixed CSS ratio of 96px to 72pt, so 12pt is 16px and 1px is 0.75pt, whatever the base.
- Treats em the same as rem. In a stylesheet em is relative to the font size of the surrounding element, so the em figure is right only where that size equals the base.
- Accepts zero, negative values and decimals, and rounds results to 12 significant figures.
- Does not read your stylesheet, does not follow nested em sizes, and does not convert viewport or percentage units.

## Example

\`\`\`
Base 16:  24px = 1.5rem = 1.5em = 18pt
Base 10:  24px = 2.4rem = 2.4em = 18pt
\`\`\`

## Privacy

The numbers are converted in the browser. No request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I convert px to rem?',
        a: 'Divide the pixel value by the root font size. With the browser default of 16px, 24px is 24 ÷ 16 = 1.5rem. To go back, multiply the rem value by the root font size.',
      },
      {
        q: 'How many pixels is 1rem?',
        a: '1rem equals the font size of the root html element. Browsers default to 16px, so 1rem is 16px unless the site or the reader has changed it. At a root size of 10px, 1rem is 10px.',
      },
      {
        q: 'What is the difference between rem and em?',
        a: 'rem is relative to the font size of the root element, so it means the same everywhere on the page. em is relative to the font size of the element it is used in, so nested em values multiply. That is why rem is the usual choice for consistent spacing and type.',
      },
      {
        q: 'How do I convert pt to px?',
        a: 'Multiply points by 96 ÷ 72, about 1.333. CSS defines an inch as both 96px and 72pt, so 12pt is 16px and 9pt is 12px. The ratio is fixed and does not depend on the base font size.',
      },
    ],
  },

  percentageCalculator: {
    title: 'Percentage Calculator',
    seo: 'Percentage Calculator: Percent Of and Change | XUtil',
    body: `A percentage calculator for four everyday questions: X percent of Y, X as a percentage of Y, percentage change, and a value plus or minus a percentage.

## How to use

1. Pick the question: X% of Y, X is what % of Y, % change, or increase / decrease.
2. Type the two numbers. Decimals and negative numbers are accepted, and the answer updates as you type.
3. Read the result and the formula beneath it, which shows the working with your numbers filled in. Copy gives the plain number.

## What it does

- **X% of Y** multiplies Y by X ÷ 100.
- **X is what % of Y** divides X by Y and multiplies by 100.
- **% change** divides the difference between the new and old values by the size of the old value. Above zero is an increase and below zero a decrease, and the plain difference is shown as well.
- **Increase / decrease** gives the value both raised and lowered by the percentage.
- Rounds to 12 significant figures, which removes floating-point leftovers such as 0.30000000000000004.
- Refuses the two sums that have no answer: a percentage of zero, and a change measured from zero.
- Does not work out compound growth, percentage points, or reverse percentages such as a price before tax.

## Example

\`\`\`
15% of 200             15 ÷ 100 × 200 = 30
25 is what % of 200    25 ÷ 200 × 100 = 12.5%
Change from 50 to 75   (75 − 50) ÷ 50 × 100 = 50%
200 increased by 15%   200 × (1 + 15 ÷ 100) = 230
\`\`\`

## Privacy

The sums are done in the browser. No request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I calculate a percentage of a number?',
        a: 'Divide the percentage by 100 and multiply by the number. 15% of 200 is 15 ÷ 100 × 200 = 30. As a quick check, 10% is the number with its decimal point moved one place to the left.',
      },
      {
        q: 'How do I calculate percentage change?',
        a: 'Subtract the old value from the new one, divide by the old value and multiply by 100. From 50 to 75 is (75 − 50) ÷ 50 × 100 = 50%, an increase. From 80 to 60 is −25%, a decrease.',
      },
      {
        q: 'How do I work out what percent one number is of another?',
        a: 'Divide the first number by the second and multiply by 100. 25 out of 200 is 25 ÷ 200 × 100 = 12.5%.',
      },
      {
        q: 'Why does a 50% increase followed by a 50% decrease not give the original number?',
        a: 'Because the second percentage is taken from a different base. 100 increased by 50% is 150, and 50% of 150 is 75, so the result is 75, not 100. Undoing a 50% increase takes a decrease of 33.33%.',
      },
    ],
  },

  aspectRatio: {
    title: 'Aspect Ratio Calculator',
    seo: 'Aspect Ratio Calculator: Simplify and Scale | XUtil',
    body: `An aspect ratio calculator that reduces a width and height to the simplest ratio, such as 1920 × 1080 to 16:9, and scales a size while keeping that ratio.

## How to use

1. Enter a width and a height, or pick a preset: 16:9, 4:3, 1:1, 21:9, 9:16 or 3:2.
2. Read the simplified ratio, the decimal form and a CSS \`aspect-ratio\` rule, and check the shape in the preview box.
3. Under Scale, type a new width or a new height. The other side is filled in to keep the same ratio.

## What it does

- Divides both sides by their greatest common divisor: 1920 × 1080 becomes 16:9, and 1280 × 1024 becomes 5:4.
- Gives the ratio as a decimal to four places, for example 1.7778 for 16:9.
- Accepts sides with up to six decimal places, so 2.35 × 1 becomes 47:20.
- Scales by cross-multiplying, and rounds the answer to two decimal places.
- Reports the exact ratio, not the nearest familiar one: 2560 × 1080 is 64:27 although it is sold as 21:9, and 1366 × 768 is 683:384, not 16:9.
- Does not resize or crop images, and does not allow for non-square pixels.

## Example

\`\`\`
1920 × 1080  →  16:9  (1.7778:1)
               aspect-ratio: 16 / 9;

16:9 at width 1280   →  height 720
16:9 at height 1080  →  width 1920
\`\`\`

## Privacy

The numbers are worked out in the browser. No request is made, and nothing is stored.`,
    faq: [
      {
        q: 'How do I calculate an aspect ratio?',
        a: 'Divide the width and the height by their greatest common divisor. For 1920 × 1080 the divisor is 120, which gives 16:9. Dividing the width by the height gives the same ratio as a decimal, 1.7778.',
      },
      {
        q: 'What is the aspect ratio of 1920 x 1080?',
        a: '16:9. The same ratio covers 1280 × 720, 2560 × 1440 and 3840 × 2160, which is why they all fill a widescreen display without bars.',
      },
      {
        q: 'How do I find the height for a given width and aspect ratio?',
        a: 'Multiply the width by the ratio height and divide by the ratio width. At 16:9, a width of 1280 gives 1280 × 9 ÷ 16 = 720. For a known height, multiply by the ratio width and divide by the ratio height.',
      },
      {
        q: 'Is 2560 x 1080 really 21:9?',
        a: 'Not exactly. 2560 × 1080 reduces to 64:27, about 2.37:1, while 21:9 is 2.33:1. The 21:9 label is shorthand for ultrawide screens; 3440 × 1440 is 43:18, about 2.39:1.',
      },
    ],
  },

  downloadTime: {
    title: 'Download Time Calculator',
    seo: 'Download Time Calculator: File Size and Speed | XUtil',
    body: `A download time calculator that works out how long a file takes to transfer at a given connection speed, or the speed needed to move it in a set time.

## How to use

1. Enter the file size and choose its unit: KB, MB, GB or TB, or the binary KiB, MiB, GiB or TiB.
2. To get the time, enter the connection speed in kbps, Mbps or Gbps, or in kB/s or MB/s if your figure is in bytes.
3. To get the speed instead, switch to "Speed from time" and enter hours, minutes and seconds.
4. Read the result, which shows the speed in both bits and bytes per second.

## What it does

- Converts the size to bits, at 8 per byte, and divides by the speed in bits per second.
- Keeps bits and bytes apart: Mbps is megabits per second, MB/s is megabytes per second, and they differ by a factor of eight.
- Treats KB, MB, GB and TB as powers of 1000, and KiB, MiB, GiB and TiB as powers of 1024.
- Writes long times in their three largest units, such as 2 hours 13 minutes 20 seconds, counting a year as 365 days.
- Gives the theoretical time at a steady speed. It does not measure your connection, and it does not allow for protocol overhead, congestion, Wi-Fi loss or a slow server, so real transfers take longer.

## Example

\`\`\`
1 GB at 100 Mbps   →  1 minute 20 seconds  (12.5 MB/s)
50 GB at 50 Mbps   →  2 hours 13 minutes 20 seconds
10 GB in 1 hour    →  22.22 Mbps  (2.778 MB/s)
\`\`\`

## Privacy

The sums are done in the browser. No request is made, no speed test is run, and nothing is stored.`,
    faq: [
      {
        q: 'How long does it take to download 1 GB?',
        a: 'At 100 Mbps, 1 GB takes 80 seconds; at 50 Mbps, 2 minutes 40 seconds; at 10 Mbps, 13 minutes 20 seconds. A gigabyte is 8,000 megabits, divided by the speed in megabits per second. These are best cases.',
      },
      {
        q: 'What is the difference between Mbps and MB/s?',
        a: 'Mbps is megabits per second and MB/s is megabytes per second. A byte is 8 bits, so 100 Mbps is 12.5 MB/s. Internet providers advertise in Mbps; browsers and download managers usually report MB/s.',
      },
      {
        q: 'Why is my download slower than the calculated time?',
        a: 'The calculation assumes the full speed for the whole transfer. In practice some capacity goes to protocol overhead, the line is shared with other devices, Wi-Fi loses packets, and the server may send more slowly than your connection can receive.',
      },
      {
        q: 'How do I calculate download time by hand?',
        a: 'Multiply the file size in megabytes by 8 to get megabits, then divide by the speed in Mbps to get seconds. A 700 MB file at 8 Mbps is 700 × 8 ÷ 8 = 700 seconds, or 11 minutes 40 seconds.',
      },
    ],
  },
};
