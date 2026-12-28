<p align="center">
  <a href="https://xutil.in">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="public/cog_dark.svg">
      <img src="public/cog_light.svg" alt="XUtil logo" width="72" height="72">
    </picture>
  </a>
</p>

<h1 align="center">XUtil</h1>

<p align="center">
  1127 free tools that run entirely in your browser. Nothing you type or open is uploaded.<br>
  <a href="https://xutil.in"><strong>xutil.in</strong></a> · <a href="https://xutil.in/guides">Guides</a> · <a href="#-self-host">Self-host</a> · <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/RohitPModani/xutil" alt="MIT licence"></a>
  <a href="https://github.com/RohitPModani/xutil/actions/workflows/ci.yml"><img src="https://github.com/RohitPModani/xutil/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/RohitPModani/xutil/releases"><img src="https://img.shields.io/github/v/release/RohitPModani/xutil?sort=date" alt="Latest release"></a>
  <a href="https://github.com/RohitPModani/xutil/stargazers"><img src="https://img.shields.io/github/stars/RohitPModani/xutil?style=flat" alt="GitHub stars"></a>
</p>

[![XUtil home page](docs/screenshot.png)](https://xutil.in)

## 💡 Why XUtil?

Most "free" online tools come at a hidden cost:
- Intrusive ads and popups  
- Data tracking and analytics  
- Account walls just to get results  
- Sluggish performance and bloated interfaces  

**XUtil fixes all that.**  
Work out a mortgage, merge two PDFs, shrink a photo, balance a chemical equation, tune a guitar or format some JSON: one site, no account, and your files stay on your device.

---

## 🚀 Features

- **Privacy-First:** Every tool runs in the browser, so your inputs never leave your device. No cookies; page views are counted with cookieless Cloudflare Web Analytics  
- **Fast as Lightning:** Built with performance in mind. Tools load instantly  
- **Ad-Free & Account-Free:** No signups. No ads. No BS  
- **One box finds everything:** Type a tool, a job (“photo smaller”) or a question (“15% of 240”, “5 miles in km”, “days until christmas”) and get the tool or the answer as you type  
- **For everyone:** Money, health, home, study, science, PDFs, photos, audio, text, games, and a full set of tools for developers  
- **Ten languages:** English, Chinese, Spanish, French, Russian, Japanese, German, Italian, Dutch and Polish. The search box understands questions in each of them, and forms take a decimal comma where people write one  
- **Works Offline:** Once loaded, the site keeps working without a connection (it's a PWA)  
- **Tested:** Every calculation has known-answer checks that run with `npm run check`

---

## 🐳 Self-host

XUtil is a static site, so it runs anywhere. The Docker image serves the same build as xutil.in behind nginx, without the site's analytics beacon.

```bash
docker run -d --name xutil --restart unless-stopped -p 8080:80 ghcr.io/rohitpmodani/xutil:latest
```

Then open http://localhost:8080. Images are published for `linux/amd64` and `linux/arm64` (Raspberry Pi, Apple silicon) with each release.

With Docker Compose:

```yaml
services:
  xutil:
    image: ghcr.io/rohitpmodani/xutil:latest
    container_name: xutil
    restart: unless-stopped
    ports:
      - "8080:80"
```

To build it yourself, clone the repo and run `docker build -t xutil .`. Without Docker, `npm ci && npm run build` produces a `dist/` folder you can serve from any static host; `nginx/default.conf` shows the URL rules it expects.

---

## 🛠️ Available Tools

<!-- tools:start -->
1127 tools in 21 categories. Each links to its page on [xutil.in](https://xutil.in).

### [Quick calculators](https://xutil.in/calculators)

- [PX to REM Converter](https://xutil.in/px-to-rem): Pixels to rem, em and points at any base font size, and back.
- [Percentage Calculator](https://xutil.in/percentage-calculator): Percent of a number, percentage change, and a value plus or minus a percentage.
- [Aspect Ratio Calculator](https://xutil.in/aspect-ratio-calculator): Simplify a width and height to a ratio such as 16:9, and scale to a new size.
- [Download Time Calculator](https://xutil.in/download-time-calculator): How long a file takes to transfer at a given speed, or the speed a deadline needs.
- [RAID Calculator](https://xutil.in/raid-calculator): Usable space and how many disks can fail for RAID 0, 1, 5, 6, 10 and ZFS RAIDZ.
- [Discount Calculator](https://xutil.in/discount-calculator): Sale price and saving, with stacked discounts and tax.
- [Sales Tax Calculator](https://xutil.in/sales-tax-calculator): Add sales tax to a price or take it out of a total.
- [Tip Calculator](https://xutil.in/tip-calculator): Tip, total and an even split of the bill.
- [Scientific Calculator](https://xutil.in/scientific-calculator): Type expressions with powers, roots, logs and trigonometry, one per line.
- [Fraction Calculator](https://xutil.in/fraction-calculator): Add, subtract, multiply and divide fractions and mixed numbers exactly.
- [Average Calculator](https://xutil.in/average-calculator): Mean, median, mode, range and more for a list.
- [Rounding Calculator](https://xutil.in/rounding-calculator): Round half up, banker’s, floor, ceiling and more, side by side.
- [Ratio Calculator](https://xutil.in/ratio-calculator): Simplify a ratio, solve a proportion, share a total.
- [GPA Calculator](https://xutil.in/gpa-calculator): Grade point average for a term and overall.
- [Final Grade Calculator](https://xutil.in/final-grade-calculator): What you need on the final exam.
- [Grade Calculator](https://xutil.in/grade-calculator): Weighted average of homework, tests and projects.
- [Unit Price Calculator](https://xutil.in/unit-price-calculator): Compare products per kilogram, litre or piece.
- [Split Bill Calculator](https://xutil.in/split-bill-calculator): Settle shared costs in the fewest payments.

### [Money & business](https://xutil.in/finance-calculators)

- [Loan Calculator](https://xutil.in/loan-calculator): Monthly payment, total interest and what paying extra would save on a fixed-rate loan.
- [Mortgage Calculator](https://xutil.in/mortgage-calculator): The full monthly cost of a home loan, with property tax, insurance and fees.
- [Amortization Schedule Calculator](https://xutil.in/amortization-schedule-calculator): Interest, principal and balance for every payment, with a CSV export.
- [EMI Calculator](https://xutil.in/emi-calculator): Equated monthly instalment and total interest for home, car and personal loans.
- [Compound Interest Calculator](https://xutil.in/compound-interest-calculator): Growth with compounding and monthly deposits, year by year.
- [Simple Interest Calculator](https://xutil.in/simple-interest-calculator): Interest on a fixed principal over years, months or days.
- [SIP Calculator](https://xutil.in/sip-calculator): Estimated value of a monthly mutual fund investment, with a yearly step-up.
- [Savings Goal Calculator](https://xutil.in/savings-goal-calculator): How much to save each month to reach a target, or how long it will take.
- [Retirement Calculator](https://xutil.in/retirement-calculator): Project a retirement pot and the income it could give in today’s money.
- [Inflation Calculator](https://xutil.in/inflation-calculator): What money will be worth, and what things will cost, after years of inflation.
- [ROI Calculator](https://xutil.in/roi-calculator): Return on investment, gain and annualised return.
- [CAGR Calculator](https://xutil.in/cagr-calculator): The steady yearly rate between two values.
- [NPV Calculator](https://xutil.in/npv-calculator): Discount a series of cash flows and compare them with the cost.
- [IRR Calculator](https://xutil.in/irr-calculator): The rate at which a series of cash flows breaks even.
- [Payback Period Calculator](https://xutil.in/payback-period-calculator): Simple and discounted payback for uneven cash flows.
- [Break-Even Calculator](https://xutil.in/break-even-calculator): How many units cover your fixed costs, and how many reach a target profit.
- [Profit Margin Calculator](https://xutil.in/profit-margin-calculator): Margin from cost and price, or the price that gives a margin.
- [Markup Calculator](https://xutil.in/markup-calculator): Selling price, profit and margin from a cost and a markup percentage.
- [VAT Calculator](https://xutil.in/vat-calculator): Add VAT to a net price or remove it from a gross one.
- [GST Calculator](https://xutil.in/gst-calculator): Add or remove GST, split into CGST and SGST or IGST.
- [Salary Calculator](https://xutil.in/salary-calculator): Convert pay between hourly, daily, weekly, monthly and yearly.
- [Overtime Pay Calculator](https://xutil.in/overtime-pay-calculator): Weekly pay with time and a half, double time or your own multiplier.
- [Commission Calculator](https://xutil.in/commission-calculator): Sales commission at a flat rate or in two tiers, plus base pay.
- [Credit Card Payoff Calculator](https://xutil.in/credit-card-payoff-calculator): How long a card balance takes to clear and what it costs.
- [Debt-to-Income Calculator](https://xutil.in/debt-to-income-calculator): The ratio lenders check before approving a loan.
- [Refinance Calculator](https://xutil.in/refinance-calculator): Whether a new loan saves money once its costs are paid.
- [Loan Comparison Calculator](https://xutil.in/loan-comparison-calculator): Two loan offers side by side, fees included.
- [Rule of 72 Calculator](https://xutil.in/rule-of-72-calculator): How long money takes to double, by the rule and exactly.
- [APR to APY Calculator](https://xutil.in/apr-to-apy-calculator): Convert a nominal rate to an effective one, and back.
- [Present Value Calculator](https://xutil.in/present-value-calculator): What a future sum or a stream of payments is worth now.
- [Future Value Calculator](https://xutil.in/future-value-calculator): Grow a sum and regular payments, like FV in a spreadsheet.
- [Annuity Calculator](https://xutil.in/annuity-calculator): The income a pot can pay, or how long it will last.
- [Depreciation Calculator](https://xutil.in/depreciation-calculator): Straight-line, declining balance and years’ digits schedules.
- [Bond Price Calculator](https://xutil.in/bond-price-calculator): Price, current yield and duration of a fixed-coupon bond.
- [Stock Average Calculator](https://xutil.in/stock-average-calculator): Average cost per share over several purchases.
- [Stock Profit Calculator](https://xutil.in/stock-profit-calculator): Net profit on a trade after fees and tax.
- [Dividend Calculator](https://xutil.in/dividend-calculator): Dividend yield, income and yield on cost over time.
- [Fixed Deposit Calculator](https://xutil.in/fixed-deposit-calculator): Maturity value and interest on a fixed deposit.
- [Recurring Deposit Calculator](https://xutil.in/recurring-deposit-calculator): What a monthly bank deposit grows to with quarterly compounding.
- [CPM Calculator](https://xutil.in/cpm-calculator): Cost per thousand impressions, budget or reach.
- [Conversion Rate Calculator](https://xutil.in/conversion-rate-calculator): Conversion rates of two versions and whether the gap is significant.
- [ROAS Calculator](https://xutil.in/roas-calculator): Return on ad spend, break-even ROAS and profit after ads.
- [Customer Lifetime Value Calculator](https://xutil.in/customer-lifetime-value-calculator): What a customer is worth and how fast they repay their cost.
- [Churn Rate Calculator](https://xutil.in/churn-rate-calculator): Churn, retention and average customer lifetime.
- [Freelance Rate Calculator](https://xutil.in/freelance-rate-calculator): The rate to charge for the income you want.
- [Price per Unit Calculator](https://xutil.in/price-per-unit-calculator): Rank pack sizes by price per gram, litre or piece.
- [Invoice Due Date Calculator](https://xutil.in/invoice-due-date-calculator): When an invoice is due under net, end-of-month and other terms.
- [WACC Calculator](https://xutil.in/wacc-calculator): Weighted average cost of capital.
- [Price Elasticity Calculator](https://xutil.in/price-elasticity-calculator): How strongly demand reacts to a price.
- [Gini Coefficient Calculator](https://xutil.in/gini-coefficient-calculator): How unevenly something is shared out.
- [Black–Scholes Calculator](https://xutil.in/black-scholes-calculator): Option prices and Greeks.
- [Sharpe Ratio Calculator](https://xutil.in/sharpe-ratio-calculator): Return set against risk.
- [Budget Calculator](https://xutil.in/budget-calculator): Splits an income into needs, wants and savings.
- [Net Worth Calculator](https://xutil.in/net-worth-calculator): What you own less what you owe.
- [FIRE Calculator](https://xutil.in/fire-calculator): When you could live from your savings.
- [Emergency Fund Calculator](https://xutil.in/emergency-fund-calculator): How much to set aside for bad times.
- [Rent vs Buy Calculator](https://xutil.in/rent-vs-buy-calculator): Buying a home against renting, year by year.
- [Kelly Criterion Calculator](https://xutil.in/kelly-criterion-calculator): The stake that grows a capital fastest.

### [Health & fitness](https://xutil.in/health-calculators)

- [BMI Calculator](https://xutil.in/bmi-calculator): Body mass index with the healthy range for your height.
- [BMR Calculator](https://xutil.in/bmr-calculator): Calories your body burns at rest, by three formulas.
- [TDEE Calculator](https://xutil.in/tdee-calculator): Daily calories to keep, lose or gain weight.
- [Macro Calculator](https://xutil.in/macro-calculator): Grams of protein, fat and carbohydrate a day.
- [Body Fat Calculator](https://xutil.in/body-fat-calculator): Body fat by the US Navy tape method.
- [Ideal Weight Calculator](https://xutil.in/ideal-weight-calculator): Four formulas beside the healthy BMI range.
- [Waist-to-Hip Ratio Calculator](https://xutil.in/waist-to-hip-ratio-calculator): Waist-to-hip and waist-to-height ratios.
- [Lean Body Mass Calculator](https://xutil.in/lean-body-mass-calculator): Weight without fat, by three formulas.
- [Body Surface Area Calculator](https://xutil.in/body-surface-area-calculator): Four formulas for body surface area.
- [Water Intake Calculator](https://xutil.in/water-intake-calculator): How much water you need a day.
- [Heart Rate Zone Calculator](https://xutil.in/heart-rate-zone-calculator): Training zones from age and resting pulse.
- [Running Pace Calculator](https://xutil.in/running-pace-calculator): Pace, speed and even splits for any run.
- [Race Time Predictor](https://xutil.in/race-time-predictor): Predict your times from 1,500 m to 50 km.
- [VO₂ Max Calculator](https://xutil.in/vo2-max-calculator): Estimate aerobic fitness without a lab.
- [One Rep Max Calculator](https://xutil.in/one-rep-max-calculator): Estimate your maximum lift and working weights.
- [Calories Burned Calculator](https://xutil.in/calories-burned-calculator): Energy used in 19 kinds of exercise.
- [Steps to Distance Calculator](https://xutil.in/steps-to-distance-calculator): Turn a step count into distance and time.
- [Due Date Calculator](https://xutil.in/due-date-calculator): Due date, trimesters and weeks along.
- [Ovulation Calculator](https://xutil.in/ovulation-calculator): Fertile window and next periods for six cycles.
- [Sleep Calculator](https://xutil.in/sleep-calculator): Bedtimes that fit whole sleep cycles.
- [Blood Sugar Converter](https://xutil.in/blood-sugar-converter): Convert glucose units and HbA1c.
- [Cholesterol Calculator](https://xutil.in/cholesterol-calculator): LDL, non-HDL and ratios from a blood test.
- [Barbell Plate Calculator](https://xutil.in/plate-calculator): Which plates to load on each side.
- [Blood Alcohol Calculator](https://xutil.in/blood-alcohol-calculator): Estimate blood alcohol and time to clear.
- [Breathing Exercise](https://xutil.in/breathing-exercise): Breathe slowly with a moving circle.

### [Home & hobbies](https://xutil.in/everyday-calculators)

- [Paint Calculator](https://xutil.in/paint-calculator): How much paint a room needs, with doors, windows and coats.
- [Tile Calculator](https://xutil.in/tile-calculator): Tiles for a floor or wall, with joints and waste.
- [Flooring Calculator](https://xutil.in/flooring-calculator): Packs of laminate, vinyl or wood for a room.
- [Concrete Calculator](https://xutil.in/concrete-calculator): Volume and bags of concrete for slabs and post holes.
- [Wallpaper Calculator](https://xutil.in/wallpaper-calculator): Rolls of wallpaper, pattern repeat included.
- [Square Footage Calculator](https://xutil.in/square-footage-calculator): Add up the area of any number of rooms.
- [Gravel and Mulch Calculator](https://xutil.in/gravel-mulch-calculator): Gravel, sand, soil or mulch for a bed or path.
- [Brick Calculator](https://xutil.in/brick-calculator): Bricks, mortar, cement and sand for a wall.
- [Roof Pitch Calculator](https://xutil.in/roof-pitch-calculator): Pitch, rafter length and area of a gable roof.
- [Stair Calculator](https://xutil.in/stair-calculator): Equal risers, run, angle and stringer length.
- [Board Foot Calculator](https://xutil.in/board-foot-calculator): Volume and cost of hardwood lumber.
- [BTU Calculator](https://xutil.in/btu-calculator): Air conditioner and heater size for a room.
- [Aquarium Volume Calculator](https://xutil.in/aquarium-volume-calculator): Real water volume, heater and filter for a tank.
- [Pool Volume Calculator](https://xutil.in/pool-volume-calculator): Water, chlorine dose and filter flow of a pool.
- [Fuel Cost Calculator](https://xutil.in/fuel-cost-calculator): What a drive costs, split between passengers.
- [Recipe Scaler](https://xutil.in/recipe-scaler): Rewrite an ingredient list for more or fewer people.
- [Coffee Ratio Calculator](https://xutil.in/coffee-ratio-calculator): Coffee for your water, for seven brewing methods.
- [Pizza Size Calculator](https://xutil.in/pizza-size-calculator): Which pizza gives more for the money.
- [Baking Pan Converter](https://xutil.in/baking-pan-converter): Resize a cake recipe for another tin.
- [TV Distance Calculator](https://xutil.in/tv-distance-calculator): How far to sit from a screen, or how big to buy.
- [Dog Age Calculator](https://xutil.in/dog-age-calculator): Dog and cat years in human years.
- [Fence Calculator](https://xutil.in/fence-calculator): Posts, rails and pickets for a fence.
- [Depth of Field Calculator](https://xutil.in/depth-of-field-calculator): What is sharp, for any camera and lens.
- [Camera Field of View Calculator](https://xutil.in/camera-field-of-view-calculator): Angle of view and full-frame equivalent.
- [Exposure Calculator](https://xutil.in/exposure-calculator): The same brightness with other settings.
- [Photo Print Size Calculator](https://xutil.in/photo-print-size-calculator): How large you can print a photo.
- [Timelapse Calculator](https://xutil.in/timelapse-calculator): Interval, photos and storage for a timelapse.
- [Video File Size Calculator](https://xutil.in/video-file-size-calculator): File size from bitrate, or bitrate from size.
- [Baker’s Percentage Calculator](https://xutil.in/bakers-percentage-calculator): Bread and pizza dough by per cent.
- [Brine Calculator](https://xutil.in/brine-calculator): Salt for fermenting and pickling.
- [Pasteurization Time Calculator](https://xutil.in/sous-vide-pasteurization-calculator): How long meat must stay hot.
- [ABV Calculator](https://xutil.in/abv-calculator): Alcohol of beer, wine and mead.
- [Priming Sugar Calculator](https://xutil.in/priming-sugar-calculator): Sugar for bottling beer.
- [Roast Cooking Time Calculator](https://xutil.in/cooking-time-calculator): When to put the roast in.
- [3D Print Cost Calculator](https://xutil.in/3d-print-cost-calculator): What a 3D print really costs.
- [Filament Length Calculator](https://xutil.in/filament-length-calculator): Weight and length of filament.
- [Knitting Gauge Calculator](https://xutil.in/knitting-gauge-calculator): How many stitches to cast on.
- [Epoxy Resin Calculator](https://xutil.in/resin-volume-calculator): Resin and hardener for a mould.
- [Candle Wax Calculator](https://xutil.in/candle-wax-calculator): Wax and fragrance for your jars.
- [Soap Lye Calculator](https://xutil.in/soap-lye-calculator): Lye for cold-process soap.
- [Fabric Calculator](https://xutil.in/fabric-calculator): How much fabric to buy.
- [Plant Spacing Calculator](https://xutil.in/plant-spacing-calculator): How many plants fit into a bed.
- [Fertilizer Calculator](https://xutil.in/fertilizer-calculator): How much fertiliser to spread.
- [Grass Seed Calculator](https://xutil.in/grass-seed-calculator): Seed for a new or old lawn.
- [Rainwater Harvesting Calculator](https://xutil.in/rainwater-harvesting-calculator): What your roof collects.
- [Solar Panel Calculator](https://xutil.in/solar-panel-calculator): How many panels, and are they worth it?
- [Appliance Energy Calculator](https://xutil.in/appliance-energy-calculator): What your devices cost in a year.
- [EV Charging Calculator](https://xutil.in/ev-charging-calculator): Charging time, cost and range.
- [Tire Size Calculator](https://xutil.in/tire-size-calculator): Compare two tyre sizes.
- [Bike Gear Calculator](https://xutil.in/bike-gear-calculator): Every gear with speed and range.
- [Engine Displacement Calculator](https://xutil.in/engine-displacement-calculator): Size and compression of an engine.
- [Horsepower Calculator](https://xutil.in/horsepower-calculator): Power from torque or acceleration.
- [Cricket Run Rate Calculator](https://xutil.in/cricket-run-rate-calculator): What it takes to win from here.
- [Net Run Rate Calculator](https://xutil.in/net-run-rate-calculator): NRR over a whole tournament.
- [Batting Average Calculator](https://xutil.in/batting-average-calculator): For cricket and baseball.
- [ERA Calculator](https://xutil.in/era-calculator): Figures for baseball pitchers.
- [Golf Handicap Calculator](https://xutil.in/golf-handicap-calculator): Handicap index by the world system.
- [Swim Pace Calculator](https://xutil.in/swim-pace-calculator): Pace per 100 m, yards and length.
- [Dog Chocolate Calculator](https://xutil.in/dog-chocolate-calculator): How dangerous was that chocolate?
- [Tally Counter](https://xutil.in/tally-counter): Count anything by clicking.
- [Scoreboard](https://xutil.in/scoreboard): Large scores for two to eight teams.
- [To-Do List](https://xutil.in/to-do-list): Tasks to tick off, kept in your browser.
- [Arch Radius Calculator](https://xutil.in/arc-radius-calculator): Radius of an arch from its span and rise.
- [Tank Volume Calculator](https://xutil.in/tank-volume-calculator): Litres in a lying, standing or round tank.
- [Rafter Length Calculator](https://xutil.in/rafter-length-calculator): Length of roof rafters with overhang.

### [Date & time](https://xutil.in/date-time-tools)

- [Unix Timestamp Converter](https://xutil.in/unix-timestamp-converter): Epoch seconds or milliseconds to a readable date, and back.
- [Epoch Clock](https://xutil.in/current-unix-timestamp): The current Unix timestamp, live, in seconds and milliseconds.
- [Timezone Converter](https://xutil.in/timezone-converter): Convert a time between cities, with DST handled.
- [Days Between Dates](https://xutil.in/days-between-dates): The exact time between two dates, in days, weeks, months and years.
- [Age Calculator](https://xutil.in/age-calculator): Exact age in years, months and days, and the next birthday.
- [Cron Expression Generator](https://xutil.in/cron-expression-generator): Describe a schedule in words and get the cron expression.
- [Cron Expression Parser](https://xutil.in/cron-parser): Explain a cron expression in words and list its next run times.
- [Date Calculator](https://xutil.in/date-calculator): Add or subtract time from a date in any time zone, and count business days.
- [Week Number Calculator](https://xutil.in/week-number-calculator): ISO and US week number, and the days it covers.
- [Day of the Week Calculator](https://xutil.in/day-of-week-calculator): The weekday of any date, past or future.
- [Leap Year Calculator](https://xutil.in/leap-year-calculator): Whether a year is a leap year, and the next ones.
- [ISO 8601 Duration Converter](https://xutil.in/iso-8601-duration-converter): Explain and write durations such as PT1H30M.
- [Time Duration Calculator](https://xutil.in/time-duration-calculator): Hours and minutes between two times, less a break.
- [Timesheet Calculator](https://xutil.in/timesheet-calculator): Add up shifts with breaks, overtime and pay.
- [Time Calculator](https://xutil.in/time-calculator): Add and subtract hours, minutes and seconds.
- [Time to Decimal Converter](https://xutil.in/decimal-time-converter): Hours and minutes to decimal hours, and back.
- [Julian Date Converter](https://xutil.in/julian-date-converter): Calendar dates to Julian dates, and back.
- [Date Format Converter](https://xutil.in/date-format-converter): One date in every common format, or your own.
- [Moon Phase Calculator](https://xutil.in/moon-phase-calculator): The Moon on any date, and the next full moons.
- [Sunrise and Sunset Calculator](https://xutil.in/sunrise-sunset-calculator): Sunrise, sunset, twilight and golden hour.
- [Easter Date Calculator](https://xutil.in/easter-date-calculator): Easter and every feast that depends on it.
- [Calendar Generator](https://xutil.in/calendar-generator): A month or year as text, Markdown or CSV.
- [Zodiac Sign Calculator](https://xutil.in/zodiac-sign-calculator): Star sign, Chinese zodiac and birthstone.
- [Excel Date Converter](https://xutil.in/excel-date-converter): Excel serial numbers to dates, and back.
- [FILETIME Converter](https://xutil.in/filetime-converter): Windows, LDAP, .NET, Chrome and Apple timestamps.
- [Discord Timestamp Generator](https://xutil.in/discord-timestamp-generator): Codes that show each reader their local time.
- [Military Time Converter](https://xutil.in/military-time-converter): 12-hour, 24-hour and military time with a chart.
- [Calendar Converter](https://xutil.in/calendar-converter): One date in twelve of the world’s calendars.
- [Quarter Calculator](https://xutil.in/quarter-calculator): Calendar and financial quarter of a date.
- [Recurring Date Calculator](https://xutil.in/recurring-date-calculator): Every date in a repeating series.
- [Age Milestone Calculator](https://xutil.in/age-milestone-calculator): When you turn 10,000 days or a billion seconds old.
- [Meeting Time Planner](https://xutil.in/meeting-time-planner): Find an hour that suits several time zones.
- [Stopwatch](https://xutil.in/stopwatch): Time anything, with laps.
- [Countdown Timer](https://xutil.in/countdown-timer): A timer with an alarm.
- [Pomodoro Timer](https://xutil.in/pomodoro-timer): 25 minutes of focus, then a break.
- [Interval Timer](https://xutil.in/interval-timer): For HIIT, Tabata and boxing.
- [Online Clock](https://xutil.in/online-clock): A large clock for your screen.
- [World Clock](https://xutil.in/world-clock): The time in several cities.
- [Chess Clock](https://xutil.in/chess-clock): A clock for two players.
- [Event Countdown](https://xutil.in/event-countdown): Days, hours and minutes until a date.
- [Alarm Clock](https://xutil.in/alarm-clock): An alarm that rings in your browser.
- [Multiple Timers](https://xutil.in/multiple-timers): Several timers at the same time.

### [Units & sizes](https://xutil.in/unit-converters)

- [Angle Converter](https://xutil.in/angle-converter): Degrees, radians, gradians and turns.
- [Area Converter](https://xutil.in/area-converter): Square metres, feet, inches and miles, acres and hectares.
- [Bits to Bytes Converter](https://xutil.in/bits-to-bytes): Bits, bytes and every prefix up to petabytes.
- [Energy Converter](https://xutil.in/energy-converter): Joules, calories, kilowatt-hours and BTU.
- [Frequency Converter](https://xutil.in/frequency-converter): Hertz, kilohertz, megahertz and RPM.
- [Fuel Economy Converter](https://xutil.in/fuel-economy-converter): Miles per gallon, km per litre and litres per 100 km.
- [Length Converter](https://xutil.in/length-converter): Metres, feet, miles, inches and nautical miles.
- [Power Converter](https://xutil.in/power-converter): Watts, kilowatts and horsepower.
- [Pressure Converter](https://xutil.in/pressure-converter): Pascals, bar, PSI and atmospheres.
- [Speed Converter](https://xutil.in/speed-converter): km/h, mph, knots and metres per second.
- [Temperature Converter](https://xutil.in/temperature-converter): Celsius, Fahrenheit, Kelvin and Rankine.
- [Time Unit Converter](https://xutil.in/time-unit-converter): Seconds, minutes, hours, days and beyond.
- [Volume Converter](https://xutil.in/volume-converter): Litres, US and imperial gallons, pints, cups and cubic metres.
- [Weight Converter](https://xutil.in/weight-converter): Kilograms, pounds, ounces, stone and tons.
- [Data Transfer Rate Converter](https://xutil.in/data-transfer-rate-converter): Mbps, MB/s, MiB/s, Gbps and daily quotas.
- [Torque Converter](https://xutil.in/torque-converter): Newton metres, pound-feet and kilogram-force.
- [Force Converter](https://xutil.in/force-converter): Newtons, kilogram-force, pound-force and kips.
- [Density Converter](https://xutil.in/density-converter): Densities in metric and US units.
- [Acceleration Converter](https://xutil.in/acceleration-converter): m/s², g-force, ft/s² and km/h per second.
- [Illuminance Converter](https://xutil.in/illuminance-converter): Lux, foot-candles and phot.
- [Flow Rate Converter](https://xutil.in/flow-rate-converter): Pumps, taps and fans in any flow unit.
- [Viscosity Converter](https://xutil.in/viscosity-converter): Dynamic viscosity in seven units.
- [Radiation Dose Converter](https://xutil.in/radiation-converter): Sieverts, millisieverts and rem.
- [Radioactivity Converter](https://xutil.in/radioactivity-converter): Becquerels, curies and decays per minute.
- [Magnetic Field Converter](https://xutil.in/magnetic-field-converter): Tesla, gauss and their multiples.
- [Astronomical Distance Converter](https://xutil.in/astronomical-distance-converter): Light-years, parsecs, AU and kilometres.
- [Electric Charge Converter](https://xutil.in/charge-converter): Battery mAh to Ah, coulombs and faradays.
- [PPM Converter](https://xutil.in/percent-to-ppm-converter): Percent, ppm, ppb, mg/kg and basis points.
- [Million, Lakh and Crore Converter](https://xutil.in/number-scale-converter): Large numbers in Western and Indian terms.
- [Feet and Inches Calculator](https://xutil.in/feet-inches-calculator): Add, subtract, multiply and divide feet and inches.
- [Height Converter](https://xutil.in/height-converter): Centimetres to feet and inches, and back.
- [Cooking Converter](https://xutil.in/cooking-converter): Cups and spoons to grams, by ingredient.
- [Oven Temperature Converter](https://xutil.in/oven-temperature-converter): Celsius, Fahrenheit, gas mark and fan.
- [Paper Size Converter](https://xutil.in/paper-size-converter): A4, Letter, photos and cards in every unit.
- [Pixels to cm Converter](https://xutil.in/pixels-to-cm-converter): Pixels to print size at any DPI.
- [Typography Unit Converter](https://xutil.in/typography-unit-converter): Points, pixels, picas, em, twips and mm.
- [Shoe Size Converter](https://xutil.in/shoe-size-converter): EU, UK, US and foot length.
- [Ring Size Converter](https://xutil.in/ring-size-converter): Ring sizes from diameter or any system.
- [Clothing Size Converter](https://xutil.in/clothing-size-converter): Dress, suit and shirt sizes by country.
- [Bra Size Calculator](https://xutil.in/bra-size-calculator): Band and cup from two measurements.
- [Coordinate Converter](https://xutil.in/coordinate-converter): Degrees, minutes, seconds to decimal and back.
- [GPS Distance Calculator](https://xutil.in/gps-distance-calculator): Distance, bearing and midpoint of two places.

### [Maths & statistics](https://xutil.in/math-calculators)

- [Decimal to Fraction Converter](https://xutil.in/decimal-to-fraction): The exact fraction for a decimal, repeating digits included.
- [Fraction to Decimal Converter](https://xutil.in/fraction-to-decimal): Decimal form of a fraction, with the repeating digits marked.
- [GCD and LCM Calculator](https://xutil.in/gcd-lcm-calculator): Greatest common divisor and least common multiple of a list.
- [Prime Factorization Calculator](https://xutil.in/prime-factorization-calculator): Break a number of up to 19 digits into primes.
- [Prime Number Checker](https://xutil.in/prime-number-checker): Test a number, see its factors and the nearest primes.
- [Prime Number Generator](https://xutil.in/prime-number-generator): List every prime in a range up to a billion.
- [Factor Calculator](https://xutil.in/factor-calculator): Every factor and factor pair of a whole number.
- [Quadratic Equation Solver](https://xutil.in/quadratic-equation-solver): Real or complex roots of ax² + bx + c = 0, with the vertex.
- [Cubic Equation Solver](https://xutil.in/cubic-equation-solver): All three roots of a cubic equation.
- [System of Equations Solver](https://xutil.in/system-of-equations-solver): Solve two or more linear equations at once.
- [Standard Deviation Calculator](https://xutil.in/standard-deviation-calculator): Sample or population deviation, variance and standard error.
- [Percentile Calculator](https://xutil.in/percentile-calculator): Percentiles, quartiles, IQR and outliers.
- [Weighted Average Calculator](https://xutil.in/weighted-average-calculator): Average values that do not count equally.
- [Z-Score Calculator](https://xutil.in/z-score-calculator): Standard score, percentile and tail probabilities.
- [Confidence Interval Calculator](https://xutil.in/confidence-interval-calculator): Interval for a mean or a proportion.
- [Sample Size Calculator](https://xutil.in/sample-size-calculator): How many survey answers you need.
- [Correlation Calculator](https://xutil.in/correlation-calculator): Pearson and Spearman correlation of two lists.
- [Linear Regression Calculator](https://xutil.in/linear-regression-calculator): Fit a straight line to points and predict values.
- [Permutation and Combination Calculator](https://xutil.in/permutation-combination-calculator): Count arrangements and selections exactly.
- [Factorial Calculator](https://xutil.in/factorial-calculator): Every digit of n! up to 5,000.
- [Fibonacci Calculator](https://xutil.in/fibonacci-calculator): List Fibonacci or Lucas numbers exactly.
- [Matrix Calculator](https://xutil.in/matrix-calculator): Multiply, add, transpose and raise matrices to a power.
- [Matrix Inverse Calculator](https://xutil.in/matrix-inverse-calculator): Inverse, determinant, rank and trace of a matrix.
- [Vector Calculator](https://xutil.in/vector-calculator): Dot product, cross product, length and angle.
- [Pythagorean Theorem Calculator](https://xutil.in/pythagorean-theorem-calculator): Find a side of a right triangle, its area and angles.
- [Triangle Calculator](https://xutil.in/triangle-calculator): Solve any triangle from three measurements.
- [Circle Calculator](https://xutil.in/circle-calculator): Everything about a circle from one measurement.
- [Area Calculator](https://xutil.in/area-calculator): Area of eight common shapes.
- [Volume Calculator](https://xutil.in/volume-calculator): Volume and surface area of eight solids.
- [Slope Calculator](https://xutil.in/slope-calculator): Slope, line equation, distance and midpoint of two points.
- [Logarithm Calculator](https://xutil.in/logarithm-calculator): Logarithm of a number in any base.
- [Exponent Calculator](https://xutil.in/exponent-calculator): Raise a number to a power, with every digit.
- [Root Calculator](https://xutil.in/root-calculator): Square, cube and nth roots, simplified.
- [Modulo Calculator](https://xutil.in/modulo-calculator): Remainders the way maths, C and Python define them, plus inverses.
- [Scientific Notation Converter](https://xutil.in/scientific-notation-converter): Convert between decimals, scientific, E and engineering notation.
- [Significant Figures Calculator](https://xutil.in/significant-figures-calculator): Count significant digits and round to as many as you want.
- [Probability Calculator](https://xutil.in/probability-calculator): Combine two independent chances, or repeat one.
- [Binomial Distribution Calculator](https://xutil.in/binomial-distribution-calculator): Chance of k successes in n tries.
- [Poisson Distribution Calculator](https://xutil.in/poisson-distribution-calculator): Chance of k events at a known average rate.
- [Normal Distribution Calculator](https://xutil.in/normal-distribution-calculator): Areas under the bell curve, and values at a percentile.
- [Arithmetic Sequence Calculator](https://xutil.in/arithmetic-sequence-calculator): Terms, nth term and sum of an arithmetic sequence.
- [Geometric Sequence Calculator](https://xutil.in/geometric-sequence-calculator): Terms, nth term and sums of a geometric sequence.
- [Complex Number Calculator](https://xutil.in/complex-number-calculator): Arithmetic, modulus and polar form of complex numbers.
- [Long Division Calculator](https://xutil.in/long-division-calculator): Division worked out line by line.
- [Multiplication Table Generator](https://xutil.in/multiplication-table-generator): Times tables of any size, with CSV export.
- [Collatz Calculator](https://xutil.in/collatz-calculator): Follow the 3n + 1 rule down to 1.
- [Pascal’s Triangle Generator](https://xutil.in/pascals-triangle-generator): Up to 100 exact rows of binomial coefficients.
- [Number to Words Converter](https://xutil.in/number-to-words): Spell out numbers for cheques, in millions or lakhs.
- [Big Number Calculator](https://xutil.in/big-number-calculator): Exact arithmetic on numbers of any length.
- [Function Grapher](https://xutil.in/function-grapher): Plot functions of x and save the graph as SVG.
- [Truth Table Generator](https://xutil.in/truth-table-generator): Truth table and sum of products for a logic expression.
- [Modular Arithmetic Calculator](https://xutil.in/modular-arithmetic-calculator): Powers, inverses and division modulo m.
- [Chinese Remainder Theorem Calculator](https://xutil.in/chinese-remainder-theorem-calculator): The number with given remainders.
- [Continued Fraction Calculator](https://xutil.in/continued-fraction-calculator): Best fractions for pi, roots and more.
- [Egyptian Fraction Calculator](https://xutil.in/egyptian-fraction-calculator): Any fraction as a sum of unit fractions.
- [Number Properties Checker](https://xutil.in/number-properties-checker): Prime, perfect, happy, Armstrong and more.
- [Catalan, Bell and Stirling Numbers](https://xutil.in/combinatorial-numbers-calculator): Catalan, Bell, Stirling, partitions, derangements.
- [Pi Digits Generator](https://xutil.in/pi-digits-generator): Up to 20,000 digits of π, e and φ.
- [Polynomial Roots Calculator](https://xutil.in/polynomial-roots-calculator): All zeros, real and complex.
- [Polynomial Calculator](https://xutil.in/polynomial-calculator): Multiply, divide, derive and integrate.
- [Definite Integral Calculator](https://xutil.in/definite-integral-calculator): The area under any curve.
- [Derivative Calculator](https://xutil.in/derivative-calculator): Slope, tangent and extremes at a point.
- [Equation Solver](https://xutil.in/equation-solver): Find every x, with any functions.
- [Eigenvalue Calculator](https://xutil.in/eigenvalue-calculator): Eigenvalues and vectors up to 10 by 10.
- [Set Operations Calculator](https://xutil.in/set-operations-calculator): Union, intersection and differences.
- [T-Test Calculator](https://xutil.in/t-test-calculator): Compare two groups from raw data.
- [Chi-Square Calculator](https://xutil.in/chi-square-calculator): Test for independence and goodness of fit.
- [Bayes’ Theorem Calculator](https://xutil.in/bayes-theorem-calculator): What a positive test really means.
- [Regular Polygon Calculator](https://xutil.in/regular-polygon-calculator): Hexagon, octagon and any other.
- [Magic Square Generator](https://xutil.in/magic-square-generator): Every row and column adds up alike.
- [Fractal Generator](https://xutil.in/fractal-generator): Koch, dragon, Hilbert and Sierpiński curves.
- [Cellular Automaton Generator](https://xutil.in/cellular-automaton-generator): Wolfram’s 256 rules as pictures.
- [Shortest Path Calculator](https://xutil.in/shortest-path-calculator): Dijkstra’s algorithm on your own network.
- [Number Sequence Solver](https://xutil.in/number-sequence-solver): Finds the rule and the next numbers.
- [Linear Interpolation Calculator](https://xutil.in/linear-interpolation-calculator): Read between the lines of a table.
- [Expected Value Calculator](https://xutil.in/expected-value-calculator): The long-run average of a gamble.
- [Lottery Odds Calculator](https://xutil.in/lottery-odds-calculator): The chance of the jackpot and less.
- [Dice Probability Calculator](https://xutil.in/dice-probability-calculator): Exactly, at least or at most a sum.
- [Birthday Paradox Calculator](https://xutil.in/birthday-paradox-calculator): Shared birthdays and hash collisions.
- [Game of Life](https://xutil.in/game-of-life): Conway’s cells, drawn by you.
- [Fractal Explorer](https://xutil.in/fractal-explorer): Zoom into Mandelbrot and Julia sets.
- [Spirograph Maker](https://xutil.in/spirograph-maker): Curves of wheels within rings.
- [Bar Chart Maker](https://xutil.in/bar-chart-maker): A bar chart from a list, sorted and with a title.
- [Pie Chart Maker](https://xutil.in/pie-chart-maker): A pie or doughnut chart with percentages.
- [Line Chart Maker](https://xutil.in/line-chart-maker): A line graph with up to eight lines.
- [Scatter Plot Maker](https://xutil.in/scatter-plot-maker): A scatter plot with its line of best fit.
- [Histogram Maker](https://xutil.in/histogram-maker): How often values fall in each range.
- [Box Plot Maker](https://xutil.in/box-plot-maker): Box and whisker plots for one or more groups.
- [ANOVA Calculator](https://xutil.in/anova-calculator): Tests whether several groups have the same mean.
- [Mann-Whitney U Test Calculator](https://xutil.in/mann-whitney-u-test-calculator): Compares two groups by ranks, exactly for small ones.
- [Fisher’s Exact Test Calculator](https://xutil.in/fisher-exact-test-calculator): Compares two groups in a yes or no question.
- [Hypergeometric Calculator](https://xutil.in/hypergeometric-distribution-calculator): Odds of drawing winners without putting them back.
- [Drop Chance Calculator](https://xutil.in/geometric-distribution-calculator): Tries needed for a rare drop or first success.
- [Moving Average Calculator](https://xutil.in/moving-average-calculator): Simple, exponential and weighted moving averages.
- [Taylor Series Calculator](https://xutil.in/taylor-series-calculator): Maclaurin series with exact coefficients.
- [Trigonometry Calculator](https://xutil.in/trigonometry-calculator): All six functions with exact values and unit circle.

### [Science & engineering](https://xutil.in/science-calculators)

- [Ohm’s Law Calculator](https://xutil.in/ohms-law-calculator): Voltage, current, resistance and power from any two of them.
- [Resistor Color Code Calculator](https://xutil.in/resistor-color-code-calculator): Read 4-band and 5-band resistors.
- [LED Resistor Calculator](https://xutil.in/led-resistor-calculator): The right series resistor for one or more LEDs.
- [Voltage Divider Calculator](https://xutil.in/voltage-divider-calculator): Output of two resistors, with or without a load.
- [Series and Parallel Calculator](https://xutil.in/series-parallel-calculator): Combine resistors, capacitors or inductors.
- [RC Time Constant Calculator](https://xutil.in/rc-time-constant-calculator): Charge time and filter frequency of a resistor and capacitor.
- [Reactance Calculator](https://xutil.in/reactance-calculator): Reactance and impedance of an RLC circuit.
- [LC Resonance Calculator](https://xutil.in/lc-resonance-calculator): Resonant frequency of a coil and capacitor.
- [Decibel Calculator](https://xutil.in/decibel-calculator): Turn ratios into decibels and back.
- [Wavelength Frequency Calculator](https://xutil.in/wavelength-frequency-calculator): Convert between wavelength and frequency for light, radio and sound.
- [Battery Life Calculator](https://xutil.in/battery-life-calculator): How long a battery lasts, including sleep current.
- [Wire Gauge Calculator](https://xutil.in/wire-gauge-calculator): Convert AWG and metric wire sizes, with resistance.
- [Voltage Drop Calculator](https://xutil.in/voltage-drop-calculator): Volts lost in a cable and the size that keeps it low.
- [Electricity Cost Calculator](https://xutil.in/electricity-cost-calculator): What an appliance costs to run.
- [Three-Phase Power Calculator](https://xutil.in/three-phase-power-calculator): Power or current of a balanced three-phase load.
- [Molar Mass Calculator](https://xutil.in/molar-mass-calculator): Molar mass and composition of any compound.
- [Molarity Calculator](https://xutil.in/molarity-calculator): How much to weigh out for a solution.
- [Dilution Calculator](https://xutil.in/dilution-calculator): Solve C₁V₁ = C₂V₂ and see how much solvent to add.
- [pH Calculator](https://xutil.in/ph-calculator): Convert between pH, pOH and ion concentrations.
- [Ideal Gas Law Calculator](https://xutil.in/ideal-gas-law-calculator): Solve PV = nRT in everyday units.
- [Half-Life Calculator](https://xutil.in/half-life-calculator): Radioactive decay and carbon dating.
- [Density Calculator](https://xutil.in/density-calculator): Density, mass or volume, with the closest material.
- [Kinetic Energy Calculator](https://xutil.in/kinetic-energy-calculator): Energy, mass or speed of a moving object.
- [Potential Energy Calculator](https://xutil.in/potential-energy-calculator): Energy of a lifted mass on Earth or elsewhere.
- [Free Fall Calculator](https://xutil.in/free-fall-calculator): Time and speed of a falling object.
- [Projectile Motion Calculator](https://xutil.in/projectile-motion-calculator): Range, height and path of a thrown object.
- [Force Calculator](https://xutil.in/force-calculator): Newton’s second law in N, kgf and lbf.
- [Momentum Calculator](https://xutil.in/momentum-calculator): Momentum and the outcome of a collision.
- [Pendulum Calculator](https://xutil.in/pendulum-calculator): Exact period for any swing angle.
- [Spring Calculator](https://xutil.in/spring-calculator): Hooke’s law, stored energy and oscillation.
- [Snell’s Law Calculator](https://xutil.in/snells-law-calculator): Refraction, critical angle and reflected light.
- [Lens Calculator](https://xutil.in/lens-calculator): Thin lens equation with the kind of image.
- [Gravity Calculator](https://xutil.in/gravity-calculator): Gravity, escape velocity and orbits of planets.
- [Coulomb’s Law Calculator](https://xutil.in/coulombs-law-calculator): Force and field between two charges.
- [Specific Heat Calculator](https://xutil.in/specific-heat-calculator): Energy and time to heat water, metals or air.
- [Dew Point Calculator](https://xutil.in/dew-point-calculator): Dew point, absolute humidity and comfort.
- [Heat Index Calculator](https://xutil.in/heat-index-calculator): How hot it feels in humid air.
- [Wind Chill Calculator](https://xutil.in/wind-chill-calculator): How cold it feels in the wind.
- [Periodic Table Lookup](https://xutil.in/periodic-table-lookup): Look up any of the 118 elements.
- [Gear Ratio Calculator](https://xutil.in/gear-ratio-calculator): Speed and torque through a pair of gears.
- [DNA Reverse Complement Tool](https://xutil.in/dna-sequence-tool): Reverse complement, GC content and translation.
- [Punnett Square Calculator](https://xutil.in/punnett-square-calculator): Genotypes and phenotypes of offspring.
- [Time Dilation Calculator](https://xutil.in/time-dilation-calculator): Special relativity for fast travellers.
- [Speed Distance Time Calculator](https://xutil.in/speed-distance-time-calculator): Speed, distance or time from the other two.
- [Capacitor Energy Calculator](https://xutil.in/capacitor-energy-calculator): Stored energy and safe discharge time.
- [Op-Amp Gain Calculator](https://xutil.in/op-amp-gain-calculator): Gain, clipping and bandwidth of an op-amp stage.
- [555 Timer Calculator](https://xutil.in/ne555-calculator): Astable and monostable 555 circuits.
- [Doppler Effect Calculator](https://xutil.in/doppler-effect-calculator): The pitch of a passing siren, the redshift of a star.
- [Black Hole Calculator](https://xutil.in/black-hole-calculator): Schwarzschild radius and more for any mass.
- [Orbital Period Calculator](https://xutil.in/orbital-period-calculator): Kepler’s third law, both ways.
- [Hohmann Transfer Calculator](https://xutil.in/hohmann-transfer-calculator): Burns and travel time between two orbits.
- [Blackbody Radiation Calculator](https://xutil.in/blackbody-radiation-calculator): Wien’s and the Stefan–Boltzmann law.
- [Photoelectric Effect Calculator](https://xutil.in/photoelectric-effect-calculator): Does this light free electrons, and how fast?
- [De Broglie Wavelength Calculator](https://xutil.in/de-broglie-wavelength-calculator): The matter wave of electrons, atoms or balls.
- [Hydrogen Spectrum Calculator](https://xutil.in/hydrogen-spectrum-calculator): Spectral lines with the Rydberg formula.
- [Reynolds Number Calculator](https://xutil.in/reynolds-number-calculator): Is the flow smooth or turbulent?
- [Pipe Pressure Drop Calculator](https://xutil.in/pipe-pressure-drop-calculator): Friction loss in pipes, with bends.
- [Terminal Velocity Calculator](https://xutil.in/terminal-velocity-calculator): How fast things fall through air.
- [Rocket Equation Calculator](https://xutil.in/rocket-equation-calculator): Tsiolkovsky’s formula, solved for any value.
- [Buoyancy Calculator](https://xutil.in/buoyancy-calculator): Archimedes: does it float, and how deep?
- [Carnot Efficiency Calculator](https://xutil.in/carnot-efficiency-calculator): The limit for engines, heat pumps and fridges.
- [Inclined Plane Calculator](https://xutil.in/inclined-plane-calculator): Forces and sliding on a slope, with friction.
- [Standing Wave Calculator](https://xutil.in/standing-wave-calculator): Harmonics of strings and organ pipes.
- [Speed of Sound Calculator](https://xutil.in/speed-of-sound-calculator): In air, water and solids, with echo time.
- [Telescope Magnification Calculator](https://xutil.in/telescope-magnification-calculator): Magnification, field and resolution.
- [Star Magnitude Calculator](https://xutil.in/star-magnitude-calculator): Brightness, distance and luminosity of stars.
- [Redshift Calculator](https://xutil.in/redshift-calculator): Distance and light travel time in an expanding universe.
- [Weight on Other Planets Calculator](https://xutil.in/planet-weight-calculator): What you would weigh on the Moon, Mars and Jupiter.
- [Earthquake Energy Calculator](https://xutil.in/earthquake-energy-calculator): Energy and strength of earthquakes compared.
- [Maidenhead Locator Converter](https://xutil.in/maidenhead-locator-converter): Grid squares for ham radio, with distance.
- [Chemical Equation Balancer](https://xutil.in/chemical-equation-balancer): Whole coefficients for any reaction, ions too.
- [Stoichiometry Calculator](https://xutil.in/stoichiometry-calculator): Limiting reactant, yield and what is left over.
- [Empirical Formula Calculator](https://xutil.in/empirical-formula-calculator): From percent composition to the formula.
- [Electron Configuration Calculator](https://xutil.in/electron-configuration-calculator): Shells of every element and its ions.
- [Nernst Equation Calculator](https://xutil.in/nernst-equation-calculator): Cell potential away from standard conditions.
- [Arrhenius Equation Calculator](https://xutil.in/arrhenius-equation-calculator): How temperature changes the speed of a reaction.
- [Buffer pH Calculator](https://xutil.in/buffer-ph-calculator): Mix a buffer for the pH you want.
- [Titration Curve Calculator](https://xutil.in/titration-curve-calculator): pH curve, equivalence point and indicator.
- [Gibbs Free Energy Calculator](https://xutil.in/gibbs-free-energy-calculator): Does a reaction run by itself?
- [Average Atomic Mass Calculator](https://xutil.in/average-atomic-mass-calculator): Weighted mean of isotope masses.
- [Boiling Point at Altitude Calculator](https://xutil.in/boiling-point-altitude-calculator): When water boils in the mountains.
- [Beer–Lambert Law Calculator](https://xutil.in/beer-lambert-calculator): A = εcl, solved for any value.
- [Michaelis–Menten Calculator](https://xutil.in/michaelis-menten-calculator): Enzyme rates, with inhibition and a plot.
- [Freezing Point Depression Calculator](https://xutil.in/freezing-point-depression-calculator): How salt lowers the freezing point.
- [Primer Melting Temperature Calculator](https://xutil.in/primer-melting-temperature-calculator): Tm of PCR primers by nearest neighbours.
- [Protein Molecular Weight Calculator](https://xutil.in/protein-molecular-weight-calculator): Weight, pI and absorptivity of a protein.
- [Hardy–Weinberg Calculator](https://xutil.in/hardy-weinberg-calculator): Allele shares, carriers and equilibrium.
- [Bacterial Growth Calculator](https://xutil.in/bacterial-growth-calculator): Cell numbers in exponential growth.
- [Map Scale Calculator](https://xutil.in/map-scale-calculator): Distances on a map in reality.
- [Antipode Calculator](https://xutil.in/antipode-calculator): The exact other side of the Earth.
- [Horizon Distance Calculator](https://xutil.in/horizon-distance-calculator): How far you see, and what is hidden.
- [Antenna Length Calculator](https://xutil.in/antenna-length-calculator): Dipole, quarter wave and loop.
- [Link Budget Calculator](https://xutil.in/link-budget-calculator): Will the radio link work?
- [Room Mode Calculator](https://xutil.in/room-mode-calculator): Resonances that make bass boom.
- [Reverberation Time Calculator](https://xutil.in/reverberation-time-calculator): How long sound lasts in a room.
- [Bragg’s Law Calculator](https://xutil.in/bragg-law-calculator): Angles of X-ray diffraction.
- [Radiation Dose Calculator](https://xutil.in/radiation-dose-calculator): Distance, time and shielding.
- [Photon Energy Calculator](https://xutil.in/photon-energy-calculator): Wavelength, frequency and energy.
- [Laser Beam Calculator](https://xutil.in/laser-beam-calculator): How a laser beam widens.
- [Wall Temperature Calculator](https://xutil.in/heat-transfer-calculator): How warm a wall is inside, layer by layer.
- [Double Pendulum Simulator](https://xutil.in/double-pendulum-simulator): Watch chaos at work.
- [Beam Deflection Calculator](https://xutil.in/beam-deflection-calculator): How far a beam bends and its largest moment.
- [Second Moment of Area Calculator](https://xutil.in/second-moment-of-area-calculator): I and W of bars, tubes and I-beams.
- [Stress and Strain Calculator](https://xutil.in/stress-strain-calculator): Stress, strain and stretch of a loaded bar.
- [Column Buckling Calculator](https://xutil.in/column-buckling-calculator): Euler load of slender columns and struts.
- [Bolt Torque Calculator](https://xutil.in/bolt-torque-calculator): Tightening torque of metric bolts M3 to M24.
- [Thermal Expansion Calculator](https://xutil.in/thermal-expansion-calculator): How much metal and plastic grow with heat.
- [Metal Weight Calculator](https://xutil.in/metal-weight-calculator): Weight of steel, aluminium and copper stock.
- [Hydraulic Cylinder Calculator](https://xutil.in/hydraulic-cylinder-calculator): Force, speed and oil of a cylinder.
- [Pump Power Calculator](https://xutil.in/pump-power-calculator): Power a pump needs, with running cost.
- [Belt Length Calculator](https://xutil.in/belt-length-calculator): Belt length, ratio and speed for two pulleys.
- [Spring Rate Calculator](https://xutil.in/spring-rate-calculator): Stiffness of a coil spring and stress in its wire.
- [Cutting Speed Calculator](https://xutil.in/cutting-speed-calculator): Spindle speed and feed for milling and drilling.
- [Tap Drill Size Calculator](https://xutil.in/tap-drill-size-calculator): Which drill to use before tapping a thread.
- [Sheet Metal Bend Calculator](https://xutil.in/sheet-metal-bend-calculator): Flat length and bend allowance of a bent sheet.
- [U-Value Calculator](https://xutil.in/u-value-calculator): Heat loss of walls, roofs and floors by layer.
- [Air Change Calculator](https://xutil.in/air-change-calculator): Fan size from room volume and air changes.
- [Transformer Calculator](https://xutil.in/transformer-calculator): Turns ratio and currents of a transformer.
- [RL Time Constant Calculator](https://xutil.in/rl-time-constant-calculator): How fast the current rises in a coil.
- [PCB Trace Width Calculator](https://xutil.in/pcb-trace-width-calculator): How wide a copper trace must be.
- [ADC Resolution Calculator](https://xutil.in/adc-resolution-calculator): Turns converter readings into volts and back.
- [SMD Resistor Code Calculator](https://xutil.in/smd-resistor-code-calculator): Reads codes such as 103, 4R7 and 01C.
- [Capacitor Code Calculator](https://xutil.in/capacitor-code-calculator): Reads codes such as 104 and 473J.
- [Heat Sink Calculator](https://xutil.in/heat-sink-calculator): Which heat sink keeps a chip cool.
- [RC Filter Calculator](https://xutil.in/rc-filter-calculator): Low-pass and high-pass filters.
- [Wheatstone Bridge Calculator](https://xutil.in/wheatstone-bridge-calculator): Output and balance of a resistor bridge.
- [Power Factor Correction Calculator](https://xutil.in/power-factor-correction-calculator): Capacitors that raise a power factor.
- [Steps per mm Calculator](https://xutil.in/stepper-steps-per-mm-calculator): Steps per mm for 3D printers and CNC.
- [Percent Yield Calculator](https://xutil.in/percent-yield-calculator): Yield of a chemical reaction.
- [Alligation Calculator](https://xutil.in/alligation-calculator): Mix two solutions to a strength.
- [Serial Dilution Calculator](https://xutil.in/serial-dilution-calculator): Pipetting plan for a dilution series.
- [PCR Master Mix Calculator](https://xutil.in/pcr-master-mix-calculator): Volumes for a PCR master mix.
- [Cell Counting Calculator](https://xutil.in/cell-counting-calculator): Cells per ml from a counting chamber.
- [RCF to RPM Calculator](https://xutil.in/centrifuge-rcf-calculator): Centrifuge speed to g-force and back.
- [Osmotic Pressure Calculator](https://xutil.in/osmotic-pressure-calculator): Osmotic pressure and whether it is isotonic.
- [Shannon Diversity Index Calculator](https://xutil.in/shannon-diversity-index-calculator): Shannon and Simpson diversity of a community.
- [Restriction Site Finder](https://xutil.in/restriction-site-finder): Where 24 enzymes cut a DNA sequence.
- [Sequence Alignment Tool](https://xutil.in/sequence-alignment-tool): Aligns DNA or protein sequences.
- [Escape Velocity Calculator](https://xutil.in/escape-velocity-calculator): Speed needed to leave a planet.
- [Roche Limit Calculator](https://xutil.in/roche-limit-calculator): Where tides tear a moon apart.
- [Habitable Zone Calculator](https://xutil.in/habitable-zone-calculator): Where water can be liquid around a star.
- [Drake Equation Calculator](https://xutil.in/drake-equation-calculator): How many civilisations may be out there.
- [Standard Atmosphere Calculator](https://xutil.in/standard-atmosphere-calculator): Air pressure and density at any altitude.
- [Air Density Calculator](https://xutil.in/air-density-calculator): Density of humid air.
- [Absolute Humidity Calculator](https://xutil.in/absolute-humidity-calculator): Grams of water in the air.
- [Shadow Length Calculator](https://xutil.in/shadow-length-calculator): Shadows, and heights of trees from them.

### [PDF](https://xutil.in/pdf-tools)

- [Merge PDF](https://xutil.in/merge-pdf): Join several PDFs, or chosen pages of each, into one.
- [Split PDF](https://xutil.in/split-pdf): Extract pages by range, or split a PDF into one file per page or every N pages.
- [Images to PDF](https://xutil.in/images-to-pdf): One image per page, with page size, orientation and margin.
- [Rotate PDF](https://xutil.in/rotate-pdf): Turn every page, or only the pages you list, by 90, 180 or 270 degrees.
- [Delete PDF Pages](https://xutil.in/delete-pdf-pages): Remove pages from a PDF by number or range, such as 2, 5-7.
- [Reorder PDF Pages](https://xutil.in/reorder-pdf-pages): Put the pages of a PDF in a new order by moving them in a list, reversing them or typing the order.
- [Add Page Numbers to PDF](https://xutil.in/add-page-numbers-to-pdf): Draw page numbers at the top or bottom of each page, with a format, a start number and a cover page to skip.
- [Watermark PDF](https://xutil.in/watermark-pdf): Stamp text such as DRAFT across the pages, centred or tiled, with size, colour, opacity and angle.
- [Remove PDF Metadata](https://xutil.in/remove-pdf-metadata): See the title, author, dates and producer stored in a PDF, then save a copy without them or its XMP metadata.
- [Text to PDF](https://xutil.in/text-to-pdf): Type or paste text and get a PDF.
- [PDF Page Resizer](https://xutil.in/pdf-page-resizer): Change the page size of a PDF.
- [Crop PDF](https://xutil.in/crop-pdf): Cut the margins off PDF pages.
- [PDF Pages per Sheet](https://xutil.in/pdf-pages-per-sheet): Several pages on one sheet.
- [PDF Booklet Maker](https://xutil.in/pdf-booklet-maker): Pages in the order for folding.
- [Add Blank Pages to PDF](https://xutil.in/add-blank-pages-to-pdf): Empty pages for notes or printing.
- [PDF Metadata Editor](https://xutil.in/pdf-metadata-editor): Change title, author and keywords.
- [PDF Page Counter and Info](https://xutil.in/pdf-info): Count pages and see what a PDF says.
- [Flatten PDF Form](https://xutil.in/flatten-pdf-form): Fix what was typed into a form.
- [PDF Form Data Extractor](https://xutil.in/pdf-form-data-extractor): Read what was filled into forms.
- [Add Image to PDF](https://xutil.in/add-image-to-pdf): Put a signature, logo or stamp on pages.
- [Split PDF Pages in Half](https://xutil.in/split-pdf-pages-in-half): Two pages from each scanned spread.
- [Interleave PDF](https://xutil.in/interleave-pdf): Merge scanned fronts and backs.
- [PDF Header and Footer](https://xutil.in/pdf-header-footer): Title, date and page on every page.
- [PDF Overlay](https://xutil.in/pdf-overlay): Put a letterhead behind your pages.
- [PDF Poster Maker](https://xutil.in/pdf-poster-maker): Print one page large on many sheets.
- [Extract Images from PDF](https://xutil.in/extract-images-from-pdf): Save the pictures inside a PDF.
- [Printable Paper Generator](https://xutil.in/printable-paper-generator): Squared, lined, dotted, music and more.
- [Invoice Generator](https://xutil.in/invoice-generator): An invoice as a PDF, without an account.
- [Address Label Maker](https://xutil.in/address-label-maker): Label sheets to print.
- [PDF to Word Converter](https://xutil.in/pdf-to-word): The text of a PDF as an editable Word document.
- [Word to PDF Converter](https://xutil.in/word-to-pdf): A Word document as a PDF, without Word.
- [PDF to Text Converter](https://xutil.in/pdf-to-text): Every word of a PDF as plain text.
- [PDF to JPG Converter](https://xutil.in/pdf-to-jpg): Each page of a PDF as a picture.
- [Compress PDF](https://xutil.in/compress-pdf): Make a PDF smaller by shrinking the pictures in it, with the text left as text.
- [Unlock PDF](https://xutil.in/unlock-pdf): Remove the password from a PDF that you can open.
- [Protect PDF](https://xutil.in/protect-pdf): Put a password on a PDF with AES-256 encryption.
- [Excel to PDF Converter](https://xutil.in/excel-to-pdf): A spreadsheet as a PDF, with one table for each sheet.
- [PDF to Excel Converter](https://xutil.in/pdf-to-excel): The tables of a PDF as a spreadsheet.

### [Images](https://xutil.in/image-tools)

- [QR Code Generator](https://xutil.in/qr-code-generator): QR codes for text, links, Wi-Fi and contacts.
- [Barcode Generator](https://xutil.in/barcode-generator): EAN, UPC, Code 128 and more as SVG or PNG.
- [Barcode / QR Reader](https://xutil.in/barcode-reader): Decode a barcode or QR code from an image or the camera.
- [Color Picker](https://xutil.in/color-picker): Pick a colour and copy it in every format.
- [Image Converter](https://xutil.in/image-converter): Convert one image or a batch between PNG, JPEG and WebP, and resize on the way.
- [Contrast Checker](https://xutil.in/contrast-checker): Contrast ratio of text on a background, against WCAG AA and AAA.
- [Favicon Generator](https://xutil.in/favicon-generator): Every favicon size from one image.
- [Image Compressor](https://xutil.in/image-compressor): Shrink one JPEG, PNG or WebP, or a whole batch, in the browser.
- [Gradient Generator](https://xutil.in/css-gradient-generator): Build a CSS gradient and copy the rule.
- [Box Shadow Generator](https://xutil.in/box-shadow-generator): Tune a shadow and copy the CSS.
- [Image Resizer & Cropper](https://xutil.in/image-resizer): Resize one image or a batch by pixels or percentage, and crop a single image with a draggable box.
- [EXIF Viewer & Remover](https://xutil.in/exif-viewer): Read a photo’s camera, date and GPS data, and strip it without re-encoding.
- [SVG to PNG Converter](https://xutil.in/svg-to-png): Render an SVG to PNG, JPEG or WebP at any size, with or without a background.
- [Colour Palette from Image](https://xutil.in/color-palette-from-image): The dominant colours of an image, with their share and CSS or JSON export.
- [Rotate and Flip Image](https://xutil.in/rotate-flip-image): Turn, mirror or straighten a picture.
- [Image Filter Editor](https://xutil.in/image-filter-editor): Brightness, contrast, colour, warmth and more.
- [Grayscale Image Converter](https://xutil.in/grayscale-image): Make a photo black and white.
- [Invert Image Colors](https://xutil.in/invert-image-colors): Turn a picture into its negative.
- [Blur Image](https://xutil.in/blur-image): Blur a photo or only its edges.
- [Sharpen Image](https://xutil.in/sharpen-image): Make a soft photo crisper.
- [Pixelate Image](https://xutil.in/pixelate-image): Hide a face or make pixel art.
- [Image Dithering Tool](https://xutil.in/image-dithering): Black and white or retro colours by dots.
- [Halftone Generator](https://xutil.in/halftone-generator): Newspaper and comic dots from a photo.
- [Duotone Image Generator](https://xutil.in/duotone-image): Two colours for shadows and lights.
- [Color Blind Image Simulator](https://xutil.in/color-blind-image-simulator): See a chart as colour-blind people do.
- [Remove Background Color](https://xutil.in/remove-image-background-color): Make a plain background see-through.
- [Image Color Replacer](https://xutil.in/image-color-replacer): Swap one colour for another.
- [Round Image Corners](https://xutil.in/round-image-corners): Round corners, circle or squircle.
- [Add Border to Image](https://xutil.in/add-border-to-image): A frame, line or shadow around a picture.
- [Fit Image to Size](https://xutil.in/fit-image-to-size): Square, story or banner without cutting.
- [Image Splitter](https://xutil.in/image-splitter): Cut a picture into equal tiles.
- [Image Collage Maker](https://xutil.in/image-collage-maker): Join pictures side by side or in a grid.
- [Sprite Sheet Generator](https://xutil.in/sprite-sheet-generator): Pack icons into one sheet with CSS.
- [Image Watermark Tool](https://xutil.in/image-watermark): Put your name on many photos at once.
- [Meme Generator](https://xutil.in/meme-generator): Text at the top and bottom of your picture.
- [Image to ASCII Art](https://xutil.in/image-to-ascii-art): A photo made of characters or Braille.
- [Image DPI Changer](https://xutil.in/image-dpi-changer): Set 300 DPI without changing a pixel.
- [Image to BMP Converter](https://xutil.in/image-to-bmp-converter): PNG or JPEG to 24-bit BMP.
- [GIF Maker](https://xutil.in/gif-maker): Turn pictures into an animated GIF.
- [GIF Speed Changer](https://xutil.in/gif-speed-changer): Make a GIF faster or slower without loss.
- [Image Difference Checker](https://xutil.in/image-difference-checker): Mark every pixel that differs.
- [Normal Map Generator](https://xutil.in/normal-map-generator): Normal maps for games and 3D.
- [Hide Text in Image](https://xutil.in/hide-text-in-image): Hide a message in a picture.
- [Find Hidden Text in Image](https://xutil.in/find-hidden-text-in-image): Read a message hidden in a picture.
- [Passport Photo Maker](https://xutil.in/passport-photo-maker): A sheet of passport photos to print.
- [Crop Image](https://xutil.in/image-cropper): Crop to a shape such as 1:1 or 16:9, or by pixels.
- [Trim Image Borders](https://xutil.in/image-trimmer): Cut away empty or plain edges by itself.
- [Remove EXIF Data](https://xutil.in/remove-exif-data): Strip location, camera and other hidden details without re-saving the picture.
- [Image Histogram](https://xutil.in/image-histogram): Red, green, blue and brightness spread of a photo.
- [Image Opacity Changer](https://xutil.in/image-opacity-changer): Make a picture partly transparent.
- [Screenshot Beautifier](https://xutil.in/screenshot-beautifier): Put a screenshot on a gradient with padding, round corners and a shadow.
- [Social Media Image Resizer](https://xutil.in/social-media-image-resizer): The right size for each network from one picture.
- [Photo to Sketch](https://xutil.in/photo-to-sketch): Turn a photo into a pencil drawing.
- [Vignette Image](https://xutil.in/image-vignette): Darken or lighten the corners of a photo.
- [Add Noise to Image](https://xutil.in/image-noise): Film grain or colour noise over a picture.
- [GIF Frame Extractor](https://xutil.in/gif-frame-extractor): Every frame of a GIF as its own picture.
- [Compress Image to Size](https://xutil.in/compress-image-to-size): Get a photo under 100 KB, 200 KB or any limit.
- [Add Text to Image](https://xutil.in/add-text-to-image): Write a caption or label on a picture, at the top, middle or bottom.
- [Image Channel Splitter](https://xutil.in/image-channel-splitter): Each colour channel as its own picture.
- [Image Edge Detector](https://xutil.in/image-edge-detector): Find the outlines in a picture.
- [Drawing Board](https://xutil.in/drawing-board): Sketch with mouse, finger or pen.
- [Signature Pad](https://xutil.in/signature-pad): Sign and save it without background.
- [Video Frame Extractor](https://xutil.in/video-frame-extractor): Save still pictures from a video.
- [HEIC to JPG Converter](https://xutil.in/heic-to-jpg): iPhone HEIC photos as JPG, PNG or WebP, several at once.
- [Video to GIF Converter](https://xutil.in/video-to-gif): A part of a video as an animated GIF.

### [Audio & device tests](https://xutil.in/audio-device-tools)

- [Note Frequency Calculator](https://xutil.in/note-frequency-calculator): Notes to hertz, hertz to notes, MIDI numbers.
- [Chord Notes Finder](https://xutil.in/chord-notes-finder): The notes of any chord, on a keyboard.
- [Musical Scale Finder](https://xutil.in/musical-scale-finder): Notes and chords of 16 scales in every key.
- [Chord Transposer](https://xutil.in/chord-transposer): Move the chords of a song to another key.
- [Song Key Finder](https://xutil.in/chord-key-finder): Which key is this chord progression in?
- [BPM Delay Time Calculator](https://xutil.in/bpm-delay-calculator): Delay, reverb and LFO times for any tempo.
- [Tempo Change Calculator](https://xutil.in/tempo-change-calculator): Percent, pitch and length at another tempo.
- [Audio Trimmer](https://xutil.in/audio-trimmer): Cut a part out of a song or recording.
- [Audio to WAV Converter](https://xutil.in/audio-to-wav-converter): MP3, M4A, OGG, FLAC or video to WAV.
- [Audio Reverser](https://xutil.in/audio-reverser): Play any sound backwards.
- [Audio Speed Changer](https://xutil.in/audio-speed-changer): Faster or slower, with or without pitch.
- [Pitch Shifter](https://xutil.in/pitch-shifter): Move a song to another key.
- [Volume Booster](https://xutil.in/volume-booster): Make a quiet recording louder.
- [Audio Fade Tool](https://xutil.in/audio-fade-tool): Fade in and fade out.
- [Audio Joiner](https://xutil.in/audio-joiner): Join songs and recordings into one.
- [Audio Loop Maker](https://xutil.in/audio-loop-maker): Repeat a sound again and again.
- [Silence Remover](https://xutil.in/silence-remover): Cut the pauses out of a recording.
- [Stereo to Mono Converter](https://xutil.in/stereo-to-mono-converter): Mix both sides, or take one.
- [Audio Channel Splitter](https://xutil.in/audio-channel-splitter): One file for each side.
- [Audio Equalizer](https://xutil.in/audio-equalizer): Bass, voice, treble, rumble and hiss.
- [Echo and Reverb Generator](https://xutil.in/echo-reverb-generator): Put a sound into a hall or a canyon.
- [BPM Detector](https://xutil.in/bpm-detector): Find the tempo of a song file.
- [Waveform Generator](https://xutil.in/waveform-generator): A picture of a sound wave.
- [Spectrogram Generator](https://xutil.in/spectrogram-generator): See which tones sound when.
- [Audio Analyzer](https://xutil.in/audio-analyzer): Length, loudness and cut-off peaks.
- [Metronome](https://xutil.in/metronome): A steady beat with tap tempo.
- [BPM Tapper](https://xutil.in/bpm-tapper): Tap along and read the tempo.
- [Tone Generator](https://xutil.in/tone-generator): Any tone from 1 Hz to 20 kHz.
- [Noise Generator](https://xutil.in/noise-generator): White, pink and brown noise.
- [Binaural Beat Generator](https://xutil.in/binaural-beat-generator): Two tones, one for each ear.
- [Speaker Test](https://xutil.in/speaker-test): Are both sides playing?
- [Hearing Test](https://xutil.in/hearing-test): The highest tone you can hear.
- [Text to Speech](https://xutil.in/text-to-speech): Have text read aloud.
- [Microphone Test](https://xutil.in/microphone-test): Does your microphone work?
- [Voice Recorder](https://xutil.in/voice-recorder): Record your voice and save it.
- [Instrument Tuner](https://xutil.in/instrument-tuner): Tune guitar, bass, ukulele and violin.
- [Sound Level Meter](https://xutil.in/sound-level-meter): How loud is it here?
- [Virtual Piano](https://xutil.in/virtual-piano): Play piano on your keyboard.
- [Drum Machine](https://xutil.in/drum-machine): Make beats in 16 steps.
- [DTMF Tone Generator](https://xutil.in/dtmf-tone-generator): The sounds of a phone keypad.
- [Ear Training](https://xutil.in/ear-training): Learn to hear musical intervals.
- [Webcam Test](https://xutil.in/webcam-test): Does your camera work?
- [Screen Recorder](https://xutil.in/screen-recorder): Record the screen and save the video.
- [Screen Resolution Checker](https://xutil.in/screen-resolution-checker): The size of your screen and window.
- [Browser Info](https://xutil.in/browser-info): What websites can see about you.
- [Battery Status](https://xutil.in/battery-status): Charge, time left and speed.
- [Keyboard Tester](https://xutil.in/keyboard-tester): Does every key work?
- [Mouse Tester](https://xutil.in/mouse-tester): Buttons, wheel and double clicks.
- [Touch Screen Test](https://xutil.in/touch-screen-test): Paint the screen to find dead zones.
- [Gamepad Tester](https://xutil.in/gamepad-tester): Buttons, sticks and drift.
- [Dead Pixel Test](https://xutil.in/dead-pixel-test): Find faulty pixels on your screen.
- [White Screen](https://xutil.in/screen-light): A plain full screen in any colour.
- [Refresh Rate Test](https://xutil.in/refresh-rate-test): How many hertz your screen runs at.
- [Online Ruler](https://xutil.in/screen-ruler): A ruler of true size on your screen.
- [Spirit Level](https://xutil.in/spirit-level): Your phone as a bubble level.
- [Keep Screen Awake](https://xutil.in/keep-screen-awake): Stops the screen from going dark.
- [Vibration Test](https://xutil.in/vibration-test): Test and design phone vibration.
- [Video to MP3 Converter](https://xutil.in/video-to-mp3): The sound of a video as an MP3, whole or only a part.
- [Audio to MP3 Converter](https://xutil.in/audio-to-mp3): WAV, M4A, OGG or FLAC to MP3 at the bitrate you choose.

### [Files & archives](https://xutil.in/file-tools)

- [ZIP File Creator](https://xutil.in/zip-file-creator): Pack files into a ZIP archive.
- [ZIP Extractor](https://xutil.in/zip-extractor): Open a ZIP and save what is in it.
- [GZ File Opener](https://xutil.in/gz-file-opener): Open .gz files, or make them.
- [TAR Extractor](https://xutil.in/tar-extractor): Open TAR and TAR.GZ archives.
- [TAR Creator](https://xutil.in/tar-creator): Pack files as TAR or TAR.GZ.
- [File Splitter](https://xutil.in/file-splitter): Cut a large file into parts.
- [File Joiner](https://xutil.in/file-joiner): Put the parts of a file together.
- [File Type Identifier](https://xutil.in/file-type-identifier): What a file really is.
- [Text Encoding Converter](https://xutil.in/text-encoding-converter): Old encodings to UTF-8.
- [Line Ending Converter](https://xutil.in/line-ending-converter): Between Windows and Linux line ends.
- [Subtitle Converter](https://xutil.in/subtitle-converter): SRT to VTT and back, or to text.
- [Subtitle Time Shifter](https://xutil.in/subtitle-time-shifter): Fix subtitles that are out of sync.
- [File to Base64](https://xutil.in/file-to-base64): Any file as Base64 or a data URL.
- [Base64 to File](https://xutil.in/base64-to-file): Base64 back to a PDF, image or ZIP.
- [Bulk File Renamer](https://xutil.in/bulk-file-renamer): New names for many files at once.
- [Duplicate File Finder](https://xutil.in/duplicate-file-finder): Files with the same content.
- [File Compare](https://xutil.in/file-comparer): Are two files the same?
- [Text File Merger](https://xutil.in/text-file-merger): Several text files into one.
- [CSV Splitter](https://xutil.in/csv-splitter): Smaller files, by rows or by column.
- [CSV Merger](https://xutil.in/csv-merger): Many CSV files into one.
- [File Checksum Verifier](https://xutil.in/file-checksum-verifier): Check a download against its checksum.
- [File Encryption](https://xutil.in/file-encryption): Protect a file with a password.
- [Dummy File Generator](https://xutil.in/dummy-file-generator): A test file of an exact size.
- [XLSX to CSV Converter](https://xutil.in/xlsx-to-csv): Excel sheets to CSV, TSV or JSON.
- [CSV to XLSX Converter](https://xutil.in/csv-to-xlsx): CSV files to an Excel workbook.
- [DOCX to Text Converter](https://xutil.in/docx-to-text): Get the text out of a Word file.
- [EPUB to Text Converter](https://xutil.in/epub-to-text): An e-book as plain text, with word count.
- [EML Viewer](https://xutil.in/eml-viewer): Open an email file and its attachments.
- [VCF to CSV Converter](https://xutil.in/vcf-to-csv): Contacts from a phone to a table.
- [CSV to VCF Converter](https://xutil.in/csv-to-vcf): A table of contacts for your phone.
- [ICS to CSV Converter](https://xutil.in/ics-to-csv): A calendar as a table.
- [Jupyter Notebook Converter](https://xutil.in/jupyter-notebook-converter): Notebooks to scripts or Markdown.
- [WhatsApp Chat Analyzer](https://xutil.in/whatsapp-chat-analyzer): Who writes most, when, and with which emoji.
- [Kindle Highlights Converter](https://xutil.in/kindle-highlights-converter): Tidy notes from Kindle highlights.
- [HAR File Analyzer](https://xutil.in/har-file-analyzer): Slow, large and failed requests.
- [GPX Analyzer](https://xutil.in/gpx-analyzer): Distance, climb and pace of a track.
- [Access Log Analyzer](https://xutil.in/access-log-analyzer): Pages, addresses and errors in a server log.
- [PPTX to Text Converter](https://xutil.in/pptx-to-text): The words of every slide, with speaker notes.
- [ODT to Text Converter](https://xutil.in/odt-to-text): The text of a LibreOffice or OpenOffice document.
- [JSON to Excel Converter](https://xutil.in/json-to-xlsx): A JSON array as an Excel sheet.
- [MBOX Viewer](https://xutil.in/mbox-viewer): Read a mailbox export and save it as CSV.
- [GPX, KML and GeoJSON Converter](https://xutil.in/gps-file-converter): Tracks and places from one map format to another.
- [Bookmarks File Converter](https://xutil.in/bookmarks-file-converter): A browser bookmarks export as a list you can sort.
- [OPML Converter](https://xutil.in/opml-converter): Podcast and feed subscriptions as a list.
- [Torrent File Viewer](https://xutil.in/torrent-file-viewer): The files, trackers, info hash and magnet link of a torrent.
- [Font File Info](https://xutil.in/font-file-info): Name, style, glyph count and licence of a font file.
- [Markdown to Word Converter](https://xutil.in/markdown-to-docx): A Word document from Markdown, with headings, lists and tables.
- [Word to Markdown Converter](https://xutil.in/docx-to-markdown): A Word document as Markdown, with headings, lists, links and tables.
- [CSV to ICS Converter](https://xutil.in/csv-to-ics): A spreadsheet of events as a calendar file.

### [Colour & design](https://xutil.in/css-design-tools)

- [Color Converter](https://xutil.in/color-converter): HEX, RGB, HSL, HSV, CMYK, OKLCH and names.
- [Color Shades Generator](https://xutil.in/color-shades-generator): A full scale of shades from one color.
- [Color Mixer](https://xutil.in/color-mixer): Blend two colors in even steps.
- [Color Harmony Generator](https://xutil.in/color-harmony-generator): Complementary, triadic, analogous and more.
- [Color Blindness Simulator](https://xutil.in/color-blindness-simulator): How colors look to color-blind people.
- [Color Name Finder](https://xutil.in/color-name-finder): What is this color called?
- [Random Color Generator](https://xutil.in/random-color-generator): Random colors and palettes that match.
- [Color Temperature Converter](https://xutil.in/color-temperature-converter): The color of light at any kelvin value.
- [CSS Clip-Path Generator](https://xutil.in/clip-path-generator): Triangles, stars, arrows and polygons.
- [CSS Border Radius Generator](https://xutil.in/border-radius-generator): Rounded corners and organic blobs.
- [CSS Text Shadow Generator](https://xutil.in/text-shadow-generator): Long, 3D, neon and outline text.
- [Glassmorphism Generator](https://xutil.in/glassmorphism-generator): Frosted glass cards in CSS.
- [Neumorphism Generator](https://xutil.in/neumorphism-generator): Soft raised and pressed shapes.
- [Cubic Bezier Generator](https://xutil.in/cubic-bezier-generator): Draw the easing curve of a transition.
- [CSS Clamp Calculator](https://xutil.in/css-clamp-calculator): Fluid type and space between two screens.
- [Type Scale Calculator](https://xutil.in/type-scale-calculator): Matching font sizes from one ratio.
- [Golden Ratio Calculator](https://xutil.in/golden-ratio-calculator): Divide any length by the golden section.
- [PPI Calculator](https://xutil.in/ppi-calculator): Pixel density and real size of a screen.
- [CSS Triangle Generator](https://xutil.in/css-triangle-generator): Arrows and corners in eight directions.
- [CSS Pattern Generator](https://xutil.in/css-pattern-generator): Dots, grids and stripes without images.
- [SVG Wave Generator](https://xutil.in/svg-wave-generator): Smooth dividers between sections.
- [SVG Blob Generator](https://xutil.in/svg-blob-generator): Soft organic shapes with a gradient.
- [Placeholder Image Generator](https://xutil.in/placeholder-image-generator): Dummy pictures without any service.
- [CSS Loader Generator](https://xutil.in/css-loader-generator): Spinners and loaders from one div.
- [CSS Grid Generator](https://xutil.in/css-grid-generator): A grid layout with a picture of it.
- [CSS Button Generator](https://xutil.in/css-button-generator): A button style with hover and focus states.
- [CSS Transform Generator](https://xutil.in/css-transform-generator): Rotate, scale, move and skew with a preview.
- [Emoji Favicon Generator](https://xutil.in/emoji-favicon-generator): A favicon from an emoji or a letter, as one line of HTML.
- [Initials Avatar Generator](https://xutil.in/initials-avatar-generator): A round or square picture with initials, coloured by name.

### [Writing & text](https://xutil.in/text-tools)

- [Text Compare](https://xutil.in/text-compare): Diff by line, word or character, unified or side by side.
- [Text Case Converter](https://xutil.in/case-converter): camelCase, snake_case, kebab-case, Title Case and more.
- [Word and Character Counter](https://xutil.in/word-counter): Characters, words, lines, bytes and reading time.
- [Word Frequency Counter](https://xutil.in/word-frequency-counter): Which words or phrases appear most, and how often.
- [Sort Lines](https://xutil.in/sort-lines): Sort lines alphabetically, numerically, by length or reversed.
- [Duplicate Line Remover](https://xutil.in/remove-duplicate-lines): Keep each line once, or list only the repeats.
- [Whitespace Remover](https://xutil.in/whitespace-remover): Strip line breaks, extra spaces or both.
- [String Reverser / Rotator](https://xutil.in/reverse-string): Reverse text by character, word or line, or rotate it.
- [Slug Generator](https://xutil.in/slug-generator): Turn titles into URL-safe slugs, one per line.
- [Lorem Ipsum Generator](https://xutil.in/lorem-ipsum-generator): Placeholder paragraphs, sentences or words.
- [Find and Replace](https://xutil.in/find-and-replace): Replace every match of plain text or a regular expression, with the matches highlighted.
- [Email and URL Extractor](https://xutil.in/email-extractor): Pull every email address and link out of text, plus IP addresses and phone numbers on request.
- [Invisible Character Detector](https://xutil.in/invisible-character-detector): Reveal and remove zero-width spaces, direction controls and other hidden Unicode characters.
- [Markdown Table Generator](https://xutil.in/markdown-table-generator): Turn CSV, spreadsheet cells or JSON into a Markdown table, or a table back into CSV.
- [ASCII Art Text Generator](https://xutil.in/ascii-art-text-generator): Turn text into a large ASCII art banner in one of 19 FIGlet fonts.
- [Add Line Numbers](https://xutil.in/add-line-numbers): Number the lines of a text, your way.
- [Add Prefix and Suffix to Lines](https://xutil.in/add-prefix-suffix): Put text before and after every line.
- [Join and Split Text](https://xutil.in/join-split-text): Lines to one row with a separator, or back.
- [Accent Remover](https://xutil.in/accent-remover): Strip accents and turn text into plain letters.
- [N-gram Generator](https://xutil.in/ngram-generator): Every run of words or letters, counted.
- [Readability Checker](https://xutil.in/readability-checker): Six readability scores for English text.
- [Syllable Counter](https://xutil.in/syllable-counter): Syllables by word and line, with a haiku check.
- [Truncate Text](https://xutil.in/truncate-text): Shorten text without cutting a word or emoji.
- [List Comparer](https://xutil.in/list-comparer): What two lists share, and what is missing.
- [Line Filter](https://xutil.in/line-filter): Keep or remove lines, like grep.
- [Text Repeater](https://xutil.in/text-repeater): Repeat a text up to 100,000 times.
- [Word Wrap](https://xutil.in/word-wrap): Wrap text at a column, or unwrap it.
- [Smart Quotes Converter](https://xutil.in/smart-quotes-converter): Straight quotes to curly ones, and back.
- [Text Similarity Checker](https://xutil.in/text-similarity): Levenshtein, Jaro–Winkler, Jaccard and more.
- [Number Extractor](https://xutil.in/extract-numbers): Pull the numbers out of a text and add them up.
- [Random Line Picker](https://xutil.in/random-line-picker): Draw winners from a list, or shuffle it.
- [Soundex Calculator](https://xutil.in/soundex-calculator): Find names that sound alike.
- [Garbled Text Fixer](https://xutil.in/garbled-text-fixer): Repair text with wrong signs such as Ã©.
- [Notepad](https://xutil.in/notepad): Notes that save themselves.
- [Flashcards](https://xutil.in/flashcards): Learn from your own cards.
- [Teleprompter](https://xutil.in/teleprompter): Read your speech from the screen.
- [Citation Generator](https://xutil.in/citation-generator): References in four styles at once.
- [Speech Time Calculator](https://xutil.in/speech-time-calculator): How long a speech takes and how many pages it fills.
- [Text Redactor](https://xutil.in/text-redactor): Blank out emails, phone numbers, card numbers and IP addresses before you share a text.
- [Markdown to Plain Text](https://xutil.in/markdown-to-text): Markdown without the symbols.
- [AI Token Estimator](https://xutil.in/ai-token-estimator): Roughly how many tokens a text is, and what it costs at your price.

### [Games & word play](https://xutil.in/word-tools)

- [Palindrome Checker](https://xutil.in/palindrome-checker): Does it read the same backwards?
- [Roman Numeral Converter](https://xutil.in/roman-numeral-converter): 1984 ⇄ MCMLXXXIV.
- [NATO Phonetic Alphabet](https://xutil.in/nato-phonetic-alphabet): Spell text out as Alfa, Bravo, Charlie.
- [Pig Latin Converter](https://xutil.in/pig-latin-translator): English to Pig Latin and back.
- [Numeronym Generator](https://xutil.in/numeronym-generator): internationalization → i18n.
- [Leetspeak Translator](https://xutil.in/leetspeak-translator): Text to l33t and back.
- [Fancy Text Generator](https://xutil.in/fancy-text-generator): Bold, script, Gothic and other Unicode letters.
- [Zalgo Text Generator](https://xutil.in/zalgo-text-generator): Glitchy, cursed text with stacked marks.
- [Dice Roller](https://xutil.in/dice-roller): Any dice for board games and role play.
- [Coin Flipper](https://xutil.in/coin-flipper): Heads or tails, once or 100,000 times.
- [Random Team Generator](https://xutil.in/random-team-generator): Split a list of names into fair groups.
- [Random Name Picker](https://xutil.in/random-name-picker): Draw winners for giveaways and classrooms.
- [Secret Santa Generator](https://xutil.in/secret-santa-generator): Draw names, and keep couples apart.
- [Round Robin Generator](https://xutil.in/round-robin-generator): Everyone plays everyone, round by round.
- [Tournament Bracket Generator](https://xutil.in/tournament-bracket-generator): A knockout tree to print, with seeding.
- [Bingo Card Generator](https://xutil.in/bingo-card-generator): 75 or 90 balls, or your own words.
- [Sudoku Solver](https://xutil.in/sudoku-solver): Solves any Sudoku at once.
- [Sudoku Generator](https://xutil.in/sudoku-generator): New puzzles with exactly one solution.
- [Word Search Generator](https://xutil.in/word-search-generator): Hide your own words in a grid.
- [Maze Generator](https://xutil.in/maze-generator): Mazes to print, with the way out.
- [Elo Rating Calculator](https://xutil.in/elo-rating-calculator): Your rating after a win, draw or loss.
- [Word Game Score Calculator](https://xutil.in/word-game-score-calculator): Scrabble and Words With Friends points.
- [Playing Card Drawer](https://xutil.in/playing-card-drawer): Draw random cards from shuffled decks.
- [Decision Maker](https://xutil.in/decision-maker): Let chance choose, with weights if you like.
- [Word Scrambler](https://xutil.in/word-scrambler): Mix letters or words for puzzles.
- [Click Speed Test](https://xutil.in/click-speed-test): How many clicks a second?
- [Spacebar Counter](https://xutil.in/spacebar-counter): How fast is your thumb?
- [Reaction Time Test](https://xutil.in/reaction-time-test): Click when it turns green.
- [Typing Speed Test](https://xutil.in/typing-speed-test): How fast do you type?
- [Aim Trainer](https://xutil.in/aim-trainer): Hit 30 targets.
- [Number Memory Test](https://xutil.in/number-memory-test): How many digits can you keep?
- [Tic Tac Toe](https://xutil.in/tic-tac-toe): Noughts and crosses.
- [Connect Four](https://xutil.in/connect-four): Four in a line.
- [2048](https://xutil.in/game-2048): Join equal tiles.
- [Minesweeper](https://xutil.in/minesweeper): Find all mines.
- [Snake](https://xutil.in/snake-game): Eat, grow, do not crash.
- [Memory Match Game](https://xutil.in/memory-match-game): Find the pairs.
- [Wheel Spinner](https://xutil.in/wheel-spinner): Spin a wheel to decide.

### [JSON & data](https://xutil.in/json-tools)

- [JSON Formatter & Validator](https://xutil.in/json-formatter): Validate, pretty-print or minify JSON without changing a value.
- [JSON Diff](https://xutil.in/json-diff): Compare two JSON documents, ignoring key order and formatting.
- [JSONPath Tester](https://xutil.in/jsonpath-tester): Query JSON with a JSONPath expression.
- [XML to JSON Converter](https://xutil.in/xml-to-json): Convert between XML and JSON, from text or a file.
- [JSON to XML Converter](https://xutil.in/json-to-xml): Build an XML document from JSON, with attributes, repeated elements and escaping handled.
- [YAML to JSON Converter](https://xutil.in/yaml-to-json): Convert between YAML and JSON, from text or a file.
- [JSON to YAML Converter](https://xutil.in/json-to-yaml): Rewrite JSON as block-style YAML for config files and manifests.
- [CSV to JSON Converter](https://xutil.in/csv-to-json): Convert between CSV and JSON, from text or a file.
- [JSON to CSV Converter](https://xutil.in/json-to-csv): Flatten a JSON array of objects into CSV rows, with a delimiter of your choice.
- [JSON to TypeScript](https://xutil.in/json-to-typescript): Infer TypeScript interfaces from a JSON sample.
- [JSON to Python Dataclass](https://xutil.in/json-to-python): Infer Python dataclasses from a JSON sample.
- [JSON to Pydantic Model](https://xutil.in/json-to-pydantic): Infer Pydantic models from a JSON sample.
- [JSON to Go Struct](https://xutil.in/json-to-go): Infer Go structs with json tags from a JSON sample.
- [JSON to Rust Struct](https://xutil.in/json-to-rust): Infer Rust structs with serde derives from a JSON sample.
- [JSON to Kotlin](https://xutil.in/json-to-kotlin): Infer Kotlin data classes from a JSON sample.
- [JSON to C# Class](https://xutil.in/json-to-csharp): Infer C# classes from a JSON sample.
- [JSON to Zod Schema](https://xutil.in/json-to-zod): Infer Zod schemas and their TypeScript types from a JSON sample.
- [JSON to Java Class](https://xutil.in/json-to-java): Infer Java records, ready for Jackson, from a JSON sample.
- [JSON to Swift Struct](https://xutil.in/json-to-swift): Infer Swift Codable structs from a JSON sample.
- [JSON to PHP Class](https://xutil.in/json-to-php): Infer PHP 8 classes with typed, promoted properties from a JSON sample.
- [TOML to JSON Converter](https://xutil.in/toml-to-json): Convert between TOML and JSON, from text or a file.
- [.env to JSON Converter](https://xutil.in/env-to-json): Convert between .env files and JSON, from text or a file.
- [JSON Schema Generator](https://xutil.in/json-schema-generator): Infer a draft 2020-12 JSON Schema from a JSON sample.
- [JSON Schema Validator](https://xutil.in/json-schema-validator): Check a JSON document against a JSON Schema and list every error.
- [JSON Key Sorter](https://xutil.in/json-sort-keys): Sort the keys of every object in a JSON document alphabetically, ascending or descending.
- [JSON Flattener](https://xutil.in/json-flatten): Flatten nested JSON into one level of path keys such as a.b[0].c.
- [JSON Unflattener](https://xutil.in/json-unflatten): Turn an object of path keys such as a.b[0].c back into nested JSON objects and arrays.
- [JSON Viewer](https://xutil.in/json-viewer): Browse JSON as a collapsible tree, search it, and copy the JSONPath of any node.
- [JSON to SQL Converter](https://xutil.in/json-to-sql): Turn a JSON array of objects into CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server.
- [CSV to SQL Converter](https://xutil.in/csv-to-sql): Turn CSV with a header row into CREATE TABLE and INSERT statements for PostgreSQL, MySQL, SQLite or SQL Server.
- [CSV to TSV Converter](https://xutil.in/csv-to-tsv): Convert between CSV and TSV, with fields quoted correctly for each.
- [CSV Viewer](https://xutil.in/csv-viewer): View CSV as a table you can sort, filter and export.
- [JSON to Markdown Table](https://xutil.in/json-to-markdown-table): A table for GitHub and docs from JSON.
- [JSON to HTML Table](https://xutil.in/json-to-html-table): An accessible HTML table from JSON.
- [CSV to HTML Table](https://xutil.in/csv-to-html-table): HTML tables from spreadsheet cells.
- [JSON Merge](https://xutil.in/json-merge): Deep merge of two JSON documents.
- [JSON Patch Generator](https://xutil.in/json-patch-generator): RFC 6902 steps between two documents.
- [JSON Patch Tester](https://xutil.in/json-patch-tester): Apply a JSON patch and see what fails.
- [JSON Minifier](https://xutil.in/json-minifier): Remove spaces, keep every digit.
- [JSON Lines Converter](https://xutil.in/json-lines-converter): JSONL and NDJSON to JSON and back.
- [JSON Pointer Tester](https://xutil.in/json-pointer-tester): Follow a pointer through your JSON.
- [JSON Path Lister](https://xutil.in/json-path-lister): The path of every value, searchable.
- [JSON Key Case Converter](https://xutil.in/json-key-case-converter): Rename all keys to another case.
- [JSON Size Analyzer](https://xutil.in/json-size-analyzer): What makes this JSON so large?
- [JSON to TOML](https://xutil.in/json-to-toml): Clean TOML for Cargo, Hugo and Python.
- [YAML to TOML](https://xutil.in/yaml-to-toml): Move settings from YAML to TOML.
- [TOML to YAML](https://xutil.in/toml-to-yaml): Move settings from TOML to YAML.
- [INI to JSON](https://xutil.in/ini-to-json): Read .ini, .cfg and .conf files.
- [JSON to INI](https://xutil.in/json-to-ini): Sections and keys from JSON.
- [Properties to JSON](https://xutil.in/properties-file-converter): Java properties to JSON and back.
- [JSON to Dart](https://xutil.in/json-to-dart): Null-safe Flutter models from JSON.
- [JSON to GraphQL](https://xutil.in/json-to-graphql): GraphQL types from a JSON sample.
- [JSON to Protobuf](https://xutil.in/json-to-protobuf): proto3 messages from a JSON sample.
- [CSV Column Extractor](https://xutil.in/csv-column-extractor): Keep, drop or reorder columns.
- [CSV Transpose](https://xutil.in/csv-transpose): Swap rows and columns.
- [CSV Sorter and Filter](https://xutil.in/csv-sorter): Sort by a column and filter rows.
- [CSV Duplicate Remover](https://xutil.in/csv-duplicate-remover): Remove repeated rows by any column.
- [CSV Joiner](https://xutil.in/csv-joiner): Merge two tables by a shared column.
- [CSV Delimiter Converter](https://xutil.in/csv-delimiter-converter): Change the separator, safely.
- [CSV Statistics](https://xutil.in/csv-statistics): Type, gaps, average of each column.
- [CSV to XML](https://xutil.in/csv-to-xml): One element per row.
- [CSV to YAML](https://xutil.in/csv-to-yaml): A YAML list from a table.
- [XML to CSV](https://xutil.in/xml-to-csv): Repeated elements as rows.
- [XML to YAML](https://xutil.in/xml-to-yaml): Elements as keys and lists.
- [XML Minifier](https://xutil.in/xml-minifier): Remove indents and comments.
- [Mock Data Generator](https://xutil.in/mock-data-generator): Made-up people, dates and numbers.
- [SQL INSERT to CSV](https://xutil.in/sql-insert-to-csv): Pull the rows out of a dump.
- [JSON Repair](https://xutil.in/json-repair): Mend JSON with missing quotes, trailing commas or cut-off ends.
- [JSON5 and JSONC to JSON](https://xutil.in/json5-to-json-converter): Strict JSON from JSON with comments, trailing commas or unquoted keys.

### [Code & markup](https://xutil.in/code-tools)

- [SQL Formatter](https://xutil.in/sql-formatter): Format and indent SQL for any dialect.
- [JavaScript Beautifier](https://xutil.in/javascript-beautifier): Format minified or messy JavaScript into readable code.
- [HTML Formatter](https://xutil.in/html-formatter): Indent and tidy HTML, or strip it down to one line.
- [XML Formatter](https://xutil.in/xml-formatter): Pretty-print or minify XML, with error positions.
- [CSS Minifier / Beautifier](https://xutil.in/css-minifier): Minify CSS, or expand it back to readable rules.
- [HTML to Markdown](https://xutil.in/html-to-markdown): Convert HTML to clean Markdown.
- [Markdown Previewer](https://xutil.in/markdown-preview): Render Markdown as you type.
- [Regex Tester](https://xutil.in/regex-tester): Test a pattern against text with live matches.
- [Regex Cheatsheet](https://xutil.in/regex-cheatsheet): Regular-expression syntax with examples.
- [cURL to Code Converter](https://xutil.in/curl-converter): Turn a curl command into fetch, axios or Python requests code.
- [String Escape / Unescape](https://xutil.in/string-escape): Escape or unescape text for JSON, JavaScript, Python, SQL, CSV, shell and regex.
- [SVG Optimizer](https://xutil.in/svg-optimizer): Shrink SVG files with SVGO and compare the result with the original.
- [SVG to JSX Converter](https://xutil.in/svg-to-jsx): Convert SVG markup to JSX or a typed React component.
- [HTML to JSX Converter](https://xutil.in/html-to-jsx): Convert an HTML fragment to JSX that compiles in React.
- [Mermaid Diagram Editor](https://xutil.in/mermaid-diagram-editor): Write Mermaid code, see the diagram as you type and export it as SVG or PNG.
- [Docker Run to Compose Converter](https://xutil.in/docker-run-to-compose): Turn docker run commands into a Compose file, or a Compose file into docker run commands.
- [YAML Formatter & Validator](https://xutil.in/yaml-formatter): Check YAML for syntax errors and re-indent it consistently.
- [Gitignore Generator](https://xutil.in/gitignore-generator): One .gitignore from templates for languages, frameworks, editors and operating systems.
- [Semver Calculator](https://xutil.in/semver-calculator): Parse and compare versions, test them against an npm range and see the next bump.
- [SQL Minifier](https://xutil.in/sql-minifier): Strip comments and collapse whitespace to put SQL on one line, leaving strings and hints intact.
- [Markdown to HTML Converter](https://xutil.in/markdown-to-html): Convert GitHub Flavoured Markdown to sanitised HTML source, with optional heading ids and a full-document wrapper.
- [Markdown Table of Contents Generator](https://xutil.in/markdown-toc-generator): Build a nested list of links to the headings of a Markdown file, with GitHub or GitLab anchors.
- [Glob Tester](https://xutil.in/glob-tester): Which files does this pattern match?
- [CSS Specificity Calculator](https://xutil.in/css-specificity-calculator): Which CSS rule wins, and why.
- [HTML Minifier](https://xutil.in/html-minifier): Remove spaces and comments safely.
- [HTML Tag Remover](https://xutil.in/html-tag-remover): Strip HTML down to readable text.
- [Code Comment Remover](https://xutil.in/code-comment-remover): Strip comments, keep strings.
- [Tabs to Spaces Converter](https://xutil.in/indentation-converter): Change the indent of code.
- [SQL IN Clause Generator](https://xutil.in/sql-in-clause-generator): A list of ids as an IN clause.
- [License Generator](https://xutil.in/license-generator): MIT, BSD, ISC and Unlicense texts.
- [EditorConfig Generator](https://xutil.in/editorconfig-generator): The same indent in every editor.
- [Conventional Commit Generator](https://xutil.in/conventional-commit-generator): Commit messages that tools can read.
- [Dockerfile Generator](https://xutil.in/dockerfile-generator): Small, safe images for six languages.
- [SSH Config Generator](https://xutil.in/ssh-config-generator): Short names for your servers.
- [Systemd Service Generator](https://xutil.in/systemd-service-generator): Run a program in the background.
- [Sorting Visualizer](https://xutil.in/sorting-visualizer): Watch sorting methods at work.
- [CSS Formatter](https://xutil.in/css-formatter): Indent and tidy CSS, SCSS or Less.
- [CSS to JS Object Converter](https://xutil.in/css-to-js-converter): CSS rules as a React style object, and back.
- [GraphQL Formatter](https://xutil.in/graphql-formatter): Indent or minify a GraphQL query or schema.
- [HTML Table Converter](https://xutil.in/html-table-converter): An HTML table as CSV, JSON or Markdown.
- [Markdown Table Formatter](https://xutil.in/markdown-table-formatter): Line up the columns of a Markdown table.
- [ASCII Tree Generator](https://xutil.in/ascii-tree-generator): A folder tree with lines from an indented list.
- [Text Table Generator](https://xutil.in/text-table-generator): A table drawn with characters, for comments and plain text.
- [Lines of Code Counter](https://xutil.in/lines-of-code-counter): Count code, comment and blank lines.
- [CSS Color Extractor](https://xutil.in/css-color-extractor): Every colour used in a stylesheet, with how often.
- [SVG Path Viewer](https://xutil.in/svg-path-viewer): Draw a path and read each of its commands.
- [SVG to CSS Background](https://xutil.in/svg-to-css-background): An SVG as a short data URL for background-image.
- [List to Array Converter](https://xutil.in/list-to-array-converter): Lines of text as an array for JavaScript, Python, PHP, Go, Java, C# or JSON.
- [.env.example Generator](https://xutil.in/env-example-generator): Your .env with every secret taken out.
- [README Generator](https://xutil.in/readme-generator): A README with install, usage, licence and badges.
- [Kubernetes Manifest Generator](https://xutil.in/kubernetes-manifest-generator): Deployment, Service and Ingress for one app.
- [GitHub Actions Workflow Generator](https://xutil.in/github-actions-workflow-generator): A CI workflow for Node, Python, Go, Rust and more.
- [tsconfig.json Generator](https://xutil.in/tsconfig-generator): TypeScript settings for Node, the browser or a library.
- [package.json Generator](https://xutil.in/package-json-generator): A valid package.json to start from.
- [.dockerignore Generator](https://xutil.in/dockerignore-generator): Keep node_modules, secrets and clutter out of an image.
- [Dependabot Config Generator](https://xutil.in/dependabot-config-generator): Automatic dependency updates for a GitHub repository.
- [PHP Serialize Converter](https://xutil.in/php-serialize-converter): PHP serialized data to JSON, and back.
- [HTML Boilerplate Generator](https://xutil.in/html-boilerplate-generator): A clean HTML5 page to start from.
- [Git Branch Name Generator](https://xutil.in/git-branch-name-generator): A tidy branch name from a ticket title.
- [Changelog Generator](https://xutil.in/changelog-generator): A release entry in the Keep a Changelog form.
- [SVG Color Changer](https://xutil.in/svg-color-changer): Change the colours of an SVG, or make it follow the text colour.
- [SVG Sprite Generator](https://xutil.in/svg-sprite-generator): Several icons in one SVG of symbols.

### [Encode & decode](https://xutil.in/encode-decode-tools)

- [Base64 Encoder / Decoder](https://xutil.in/base64): Base64, Base32 and Base58 in both directions, plus Nano’s Base32 for keys in hex.
- [JWT Decoder](https://xutil.in/jwt-decoder): Read a token’s header and payload, and check its signature.
- [URL Encoder / Decoder](https://xutil.in/url-encoder): Percent-encode text for URLs, or decode it back.
- [URL Parser](https://xutil.in/url-parser): Break a URL into host, path, query and fragment.
- [HTML Entities](https://xutil.in/html-entities): Escape &, < and > for HTML, or unescape them.
- [Base64 Image Encoder](https://xutil.in/image-to-base64): Image to a Base64 data URL for CSS or HTML, or decode one back.
- [Base64 to Image Converter](https://xutil.in/base64-to-image): Turn a Base64 string or data URL back into an image you can see and download.
- [Text to Binary / Hex Converter](https://xutil.in/text-to-binary): Text to binary, hex, octal or decimal, and back.
- [Base Number Converter](https://xutil.in/number-base-converter): Binary, octal, decimal, hex and any base up to 36.
- [Morse Code Translator](https://xutil.in/morse-code-translator): Text to dots and dashes, and back.
- [ROT13 / Caesar Cipher](https://xutil.in/caesar-cipher): Shift letters by any amount, or ROT13 in one click.
- [SAML Decoder](https://xutil.in/saml-decoder): Decode a SAMLRequest or SAMLResponse to readable XML, with issuer, NameID, conditions and attributes.
- [Unicode Inspector](https://xutil.in/unicode-inspector): See the code point, UTF-8 bytes, UTF-16 units, escapes, category, script and block of every character in a text.
- [Hex Viewer](https://xutil.in/hex-viewer): Open any file and read its bytes as a hex dump with offsets and an ASCII column, a page at a time.
- [ROT13 and ROT47 Cipher](https://xutil.in/rot13-rot47-cipher): Hide or reveal text by rotating characters.
- [Vigenère Cipher](https://xutil.in/vigenere-cipher): Encrypt with a keyword, Beaufort and autokey too.
- [Atbash Cipher](https://xutil.in/atbash-cipher): A becomes Z: the mirrored alphabet.
- [Affine Cipher](https://xutil.in/affine-cipher): E(x) = ax + b mod 26, both ways.
- [Rail Fence Cipher](https://xutil.in/rail-fence-cipher): The zigzag transposition cipher, drawn.
- [XOR Cipher](https://xutil.in/xor-cipher): Combine text with a key, byte by byte.
- [Bacon Cipher](https://xutil.in/bacon-cipher): Letters as five As and Bs.
- [Letters to Numbers Converter](https://xutil.in/letter-number-converter): The A1Z26 cipher, both ways.
- [Polybius Square and Tap Code](https://xutil.in/polybius-square-cipher): Row and column numbers, or prisoners’ taps.
- [Base62 Encoder](https://xutil.in/base62-encoder): Short codes from digits and letters only.
- [Base85 Encoder](https://xutil.in/base85-encoder): Ascii85 and Z85, both ways.
- [Base45 Encoder](https://xutil.in/base45-encoder): The encoding used in health QR codes.
- [Punycode Converter](https://xutil.in/punycode-converter): International domain names to ASCII, and back.
- [Quoted-Printable Encoder](https://xutil.in/quoted-printable-encoder): Read and write encoded email text.
- [Gzip Text Compressor](https://xutil.in/gzip-compressor): Compress and decompress gzip, zlib and deflate.
- [Query String Parser](https://xutil.in/query-string-parser): URL parameters to JSON, and back.
- [Basic Auth Header Generator](https://xutil.in/basic-auth-generator): Build or decode an Authorization header.
- [Data URL Generator](https://xutil.in/data-url-generator): Put SVG, CSS or text into a URL.
- [Braille Translator](https://xutil.in/braille-translator): English text to Braille cells, and back.
- [Bitwise Calculator](https://xutil.in/bitwise-calculator): AND, OR, XOR, NOT, shifts and rotation.
- [Two’s Complement Converter](https://xutil.in/twos-complement-converter): Signed numbers as binary and hex.
- [IEEE 754 Converter](https://xutil.in/ieee-754-converter): How a float is stored, bit by bit.
- [Gray Code Converter](https://xutil.in/gray-code-converter): Binary to Gray code, and back.
- [Run-Length Encoder](https://xutil.in/run-length-encoder): Compress runs of repeated characters.
- [Base32 Encoder and Decoder](https://xutil.in/base32-encoder): Base32 and Base32hex, as used by 2FA secrets.
- [Base58 Encoder and Decoder](https://xutil.in/base58-encoder): Base58 as used by Bitcoin, Solana and IPFS.
- [Hex to Base64 Converter](https://xutil.in/hex-base64-converter): Hex bytes to Base64 and back.
- [Endianness Converter](https://xutil.in/endianness-converter): Swap the byte order of a hex value.
- [Unicode Normalizer](https://xutil.in/unicode-normalizer): Put text into one Unicode form and see what changed.

### [Passwords & security](https://xutil.in/security-tools)

- [Password Generator](https://xutil.in/password-generator): Random passwords with length and character-set controls.
- [Hash Generator](https://xutil.in/hash-generator): MD5, SHA-1, SHA-2 and HMAC for text or a file, with a checksum comparison.
- [Bcrypt Generator](https://xutil.in/bcrypt-generator): Hash a password with bcrypt, or check one against a hash.
- [AES Encrypt / Decrypt](https://xutil.in/aes-encryption): Encrypt text with a passphrase using AES-256-GCM, or decrypt it.
- [UUID / GUID Generator](https://xutil.in/uuid-generator): Create UUIDs, version 4, 5 or 7, and inspect existing ones.
- [ULID Generator](https://xutil.in/ulid-generator): Sortable 26-character IDs with a time prefix.
- [Random Number Generator](https://xutil.in/random-number-generator): Random integers in a range, one or many, with or without repeats.
- [Certificate Decoder](https://xutil.in/certificate-decoder): Read an X.509 certificate or CSR: subject, issuer, expiry, SANs, key and fingerprints.
- [JWT Encoder & Verifier](https://xutil.in/jwt-encoder): Sign a JWT with HS256, HS384 or HS512, or verify a token against a secret or public key.
- [TOTP Code Generator](https://xutil.in/totp-generator): The current 2FA code for a Base32 secret or otpauth URI, and new secrets with a QR code.
- [RSA & SSH Key Generator](https://xutil.in/rsa-key-generator): RSA key pairs, and Ed25519 where the browser supports it, as PEM and OpenSSH files.
- [Htpasswd Generator](https://xutil.in/htpasswd-generator): Create .htpasswd lines with bcrypt, Apache MD5 or SHA-1, or check a password against one.
- [Argon2 Hash Generator](https://xutil.in/argon2-hash-generator): Hash a password with Argon2id, Argon2i or Argon2d, or check one against a hash.
- [Nano ID Generator](https://xutil.in/nanoid-generator): Nano IDs of any length from a preset or custom alphabet, with entropy and collision odds.
- [Passphrase Generator](https://xutil.in/passphrase-generator): Random-word passphrases of 3 to 12 words, with the entropy shown.
- [HMAC Generator](https://xutil.in/hmac-generator): Sign a message with a key, or check a signature.
- [CRC32 Checksum Calculator](https://xutil.in/crc32-checksum-calculator): CRC-32, CRC-16, CRC-8, Adler-32 and xxHash.
- [PBKDF2 and scrypt Generator](https://xutil.in/pbkdf2-generator): Derive a key from a password.
- [Password Strength Checker](https://xutil.in/password-strength-checker): How long a password would hold out.
- [UUID Decoder](https://xutil.in/uuid-decoder): Version, variant and creation time of a UUID.
- [UUID v5 Generator](https://xutil.in/uuid-v5-generator): Fixed UUIDs from names, with v3 and v5.
- [Snowflake ID Decoder](https://xutil.in/snowflake-id-decoder): When a Discord, X or Instagram ID was made.
- [Credit Card Validator](https://xutil.in/credit-card-validator): Luhn check and network of a card number.
- [IBAN Validator](https://xutil.in/iban-validator): Check one IBAN or a whole list.
- [ISBN Converter](https://xutil.in/isbn-converter): Convert and check book numbers.
- [Barcode Check Digit Calculator](https://xutil.in/barcode-check-digit-calculator): The last digit of EAN, UPC, GTIN and SSCC.
- [VIN Decoder](https://xutil.in/vin-decoder): Country, maker, year and check digit of a car.
- [IMEI Validator](https://xutil.in/imei-validator): Check the serial number of a phone.
- [PKCE Generator](https://xutil.in/pkce-generator): Code verifier and challenge for OAuth.
- [SRI Hash Generator](https://xutil.in/sri-hash-generator): Integrity hashes for scripts from a CDN.
- [GSTIN and PAN Validator](https://xutil.in/gstin-validator): Check Indian GST, PAN, TAN and IFSC numbers.
- [SSH Key Fingerprint](https://xutil.in/ssh-key-fingerprint): The SHA256 and MD5 fingerprint of a public key.
- [Secret Key Generator](https://xutil.in/secret-key-generator): Random keys for JWT, Django, Laravel or any app.
- [Hash Identifier](https://xutil.in/hash-identifier): Tell which kind of hash a string is.
- [PEM to JWK Converter](https://xutil.in/pem-to-jwk-converter): A key in PEM form as a JWK with its key ID, and back.
- [MongoDB ObjectId Decoder](https://xutil.in/objectid-decoder): The creation time inside an ObjectId, and the first id of any date for range queries.
- [CRC Calculator](https://xutil.in/crc-calculator): CRC-8, CRC-16 and CRC-32 in their common variants, Adler-32 and Fletcher-16.

### [Websites & SEO](https://xutil.in/webmaster-tools)

- [Meta Tag Generator](https://xutil.in/meta-tag-generator): Title, description, Open Graph and Twitter card tags, with previews.
- [Robots.txt Generator](https://xutil.in/robots-txt-generator): A robots.txt with allow and disallow rules, sitemaps and an AI crawler block.
- [Redirect Generator](https://xutil.in/redirect-generator): 301 and 302 rules for Apache, Nginx, Vercel, Netlify or a meta refresh.
- [UTM Link Builder](https://xutil.in/utm-builder): Add UTM campaign tags to a link, or split a tagged link into fields.
- [SPF & DMARC Record Generator](https://xutil.in/spf-dmarc-generator): SPF and DMARC TXT records, with the SPF lookup count and long values split for DNS.
- [SERP Preview](https://xutil.in/serp-preview): How your page may look in Google.
- [FAQ Schema Generator](https://xutil.in/faq-schema-generator): FAQPage structured data from plain text.
- [Breadcrumb Schema Generator](https://xutil.in/breadcrumb-schema-generator): BreadcrumbList structured data.
- [Article Schema Generator](https://xutil.in/article-schema-generator): Structured data for posts and news.
- [Product Schema Generator](https://xutil.in/product-schema-generator): Structured data with price and rating.
- [Local Business Schema Generator](https://xutil.in/local-business-schema-generator): Structured data for shops and offices.
- [Event Schema Generator](https://xutil.in/event-schema-generator): Structured data for events.
- [Organization Schema Generator](https://xutil.in/organization-schema-generator): Structured data about who you are.
- [XML Sitemap Generator](https://xutil.in/sitemap-generator): A valid sitemap from a list of pages.
- [Sitemap URL Extractor](https://xutil.in/sitemap-url-extractor): All addresses of a sitemap as a list.
- [Hreflang Generator](https://xutil.in/hreflang-generator): Link the language versions of a page.
- [Keyword Density Checker](https://xutil.in/keyword-density-checker): How often words and phrases appear.
- [Mailto Link Generator](https://xutil.in/mailto-link-generator): Email links with subject and text.
- [WhatsApp Link Generator](https://xutil.in/whatsapp-link-generator): A link that opens a chat with you.
- [Web App Manifest Generator](https://xutil.in/web-app-manifest-generator): Make a website installable.
- [Security.txt Generator](https://xutil.in/security-txt-generator): Tell finders where to report weaknesses.
- [Content Security Policy Generator](https://xutil.in/content-security-policy-generator): A strict CSP for your server.
- [Set-Cookie Generator](https://xutil.in/cookie-header-generator): Cookies with the right attributes.
- [Cache-Control Generator](https://xutil.in/cache-control-generator): The right caching header, explained.
- [Security Headers Generator](https://xutil.in/security-headers-generator): HSTS, nosniff and more for your server.
- [.htaccess Generator](https://xutil.in/htaccess-generator): HTTPS, www, caching for Apache.
- [Nginx Config Generator](https://xutil.in/nginx-config-generator): Static sites, apps, PHP and proxies.
- [Tracking Parameter Remover](https://xutil.in/tracking-parameter-remover): Strip utm, fbclid and gclid from links.
- [llms.txt Generator](https://xutil.in/llms-txt-generator): A short guide to your site for AI.
- [Calendar Event Generator](https://xutil.in/ics-event-generator): An .ics file and a Google Calendar link.
- [vCard Generator](https://xutil.in/vcard-generator): A contact file for phones and QR codes.
- [YouTube Embed Code Generator](https://xutil.in/youtube-embed-generator): Responsive player code from any link.
- [Srcset Generator](https://xutil.in/srcset-generator): Responsive images in the right sizes.
- [RSS Feed Generator](https://xutil.in/rss-feed-generator): A valid feed from a simple list.
- [A/B Test Calculator](https://xutil.in/ab-test-calculator): Whether version B really beats version A.
- [Robots.txt Tester](https://xutil.in/robots-txt-tester): Check whether a crawler may fetch an address, and which rule decides.
- [Meta Tag Checker](https://xutil.in/meta-tag-checker): Title, description, canonical, Open Graph and Twitter tags of a page, with what is missing.
- [Heading Structure Checker](https://xutil.in/heading-structure-checker): The h1 to h6 outline of a page, with skipped levels.
- [HTML Link Extractor](https://xutil.in/html-link-extractor): Every link in a page: address, text, nofollow, internal or external.
- [JSON-LD Extractor](https://xutil.in/json-ld-extractor): Pull the structured data out of a page and check that it parses.
- [Social Share Link Generator](https://xutil.in/social-share-link-generator): Share links for X, Facebook, LinkedIn, WhatsApp, Telegram, Reddit, Pinterest and email.
- [Recipe Schema Generator](https://xutil.in/recipe-schema-generator): Structured data for a recipe.
- [Video Schema Generator](https://xutil.in/video-schema-generator): Structured data for a video.
- [Job Posting Schema Generator](https://xutil.in/job-posting-schema-generator): Structured data for a job advert.
- [Software App Schema Generator](https://xutil.in/software-app-schema-generator): Structured data for an app or program.
- [Ads.txt Generator](https://xutil.in/ads-txt-generator): The file that lists who may sell your ad space.
- [Iframe Generator](https://xutil.in/iframe-generator): Embed code with size, lazy loading and sandbox.
- [CORS Header Generator](https://xutil.in/cors-header-generator): CORS headers for Nginx, Apache, Express or plain HTTP.
- [Uptime Calculator](https://xutil.in/uptime-calculator): What 99.9% allows per day, week, month and year.
- [Website Bandwidth Calculator](https://xutil.in/website-bandwidth-calculator): How much transfer a site needs.
- [Email Header Analyzer](https://xutil.in/email-header-analyzer): Where a message went, how long each hop took, and SPF, DKIM and DMARC results.
- [HTTP Header Checker](https://xutil.in/http-header-checker): Read response headers and see which security headers are missing.
- [Cookie Parser](https://xutil.in/cookie-parser): Split a Cookie or Set-Cookie header into its parts.
- [Email Signature Generator](https://xutil.in/email-signature-generator): A tidy HTML signature for Gmail, Outlook or Apple Mail.
- [Email Obfuscator](https://xutil.in/email-obfuscator): Hide an address from scrapers and keep it clickable.
- [Resource Hints Generator](https://xutil.in/resource-hints-generator): Preload, preconnect and dns-prefetch tags.
- [YouTube Thumbnail Links](https://xutil.in/youtube-thumbnail-links): The address of every thumbnail size of a video.
- [Social Image Size Guide](https://xutil.in/open-graph-image-sizes): Post, story, cover and preview sizes for each network.
- [SPF Record Checker](https://xutil.in/spf-record-checker): Read an SPF record, count its DNS lookups and find mistakes.
- [DKIM Record Checker](https://xutil.in/dkim-record-checker): Read a DKIM record and measure its key.
- [DMARC Report Analyzer](https://xutil.in/dmarc-report-analyzer): Make sense of a DMARC aggregate report.
- [Email List Cleaner](https://xutil.in/email-list-cleaner): Remove duplicates and badly formed addresses from a list.
- [URL List Cleaner](https://xutil.in/url-list-cleaner): Tidy, sort and de-duplicate a list of links, or keep only the domains.
- [Keyword Combiner](https://xutil.in/keyword-combiner): Every combination of two or three word lists, for ads and research.
- [Map Link Generator](https://xutil.in/map-link-generator): A link that opens a place in Google Maps, Apple Maps or OpenStreetMap.
- [Call and SMS Link Generator](https://xutil.in/tel-sms-link-generator): Links that start a call or a text message.

### [Network & reference](https://xutil.in/network-reference-tools)

- [CIDR / Subnet Calculator](https://xutil.in/cidr-calculator): Network, broadcast, mask and host count for an IPv4 CIDR block.
- [Chmod Calculator](https://xutil.in/chmod-calculator): File permissions as octal (755) or symbolic (rwxr-xr-x).
- [HTTP Status Codes](https://xutil.in/http-status-codes): Every HTTP status code with what it means and when to use it.
- [MIME Types](https://xutil.in/mime-types): Common MIME types by file extension, searchable.
- [Port Numbers](https://xutil.in/port-numbers): Well-known and registered TCP and UDP ports and the services behind them.
- [ASCII Table](https://xutil.in/ascii-table): Every ASCII character with its decimal, hex, octal, binary and HTML code.
- [Emoji List](https://xutil.in/emoji-list): Every emoji by category: click to copy it, with code points and HTML, JavaScript and CSS escapes.
- [HTTP Headers](https://xutil.in/http-headers): Request and response headers with their meaning, an example value and the defining spec.
- [Country Codes](https://xutil.in/country-codes): ISO 3166-1 country codes with dialling code, capital, continent, currency and flag.
- [Currency Codes](https://xutil.in/currency-codes): ISO 4217 currency codes with name, symbol, decimal places and the countries that use each one.
- [JavaScript Key Code Viewer](https://xutil.in/javascript-keycode): Press a key to see event.key, event.code, keyCode, location and modifiers.
- [User Agent Parser](https://xutil.in/user-agent-parser): Read the browser, engine, operating system and device type out of a user-agent string.
- [IPv6 Subnet Calculator](https://xutil.in/ipv6-subnet-calculator): Range, address count, type and reverse DNS name for an IPv6 prefix, and the subnets inside it.
- [WireGuard Config Generator](https://xutil.in/wireguard-config-generator): Keys, a server wg0.conf and a config with a QR code for each peer, made in the browser.
- [MAC Address Formatter](https://xutil.in/mac-address-formatter): Convert a MAC address to colon, hyphen, Cisco dotted or bare form and inspect its flag bits.
- [CIDR Splitter](https://xutil.in/cidr-splitter): Split an IPv4 block into equal subnets by prefix length or by count, with each network, broadcast and host range.
- [IP Range to CIDR](https://xutil.in/ip-range-to-cidr): Convert an IPv4 address range into the fewest CIDR blocks that cover it exactly, or a CIDR block into its first and last address.
- [IPv4 Address Converter](https://xutil.in/ipv4-address-converter): All forms of an IPv4 address.
- [IPv6 Expander](https://xutil.in/ipv6-expander): Write IPv6 in full or shortest form.
- [Subnet Cheat Sheet](https://xutil.in/subnet-cheat-sheet): Masks and hosts from /0 to /32.
- [VLSM Calculator](https://xutil.in/vlsm-calculator): Subnets of different sizes.
- [CIDR Merger](https://xutil.in/cidr-merger): Join neighbouring networks.
- [IP in Subnet Checker](https://xutil.in/ip-in-subnet-checker): Which addresses lie in which network.
- [Reverse DNS Generator](https://xutil.in/reverse-dns-generator): PTR names and records.
- [EUI-64 Calculator](https://xutil.in/eui-64-calculator): IPv6 address from a MAC address.
- [MAC Address Generator](https://xutil.in/mac-address-generator): Random addresses for virtual machines.
- [IPv6 ULA Generator](https://xutil.in/ipv6-ula-generator): A private IPv6 prefix of your own.
- [Umask Calculator](https://xutil.in/umask-calculator): Rights of new files and folders.
- [Language Codes](https://xutil.in/language-codes): ISO 639 codes with own names.
- [File Signatures](https://xutil.in/file-signatures): Magic numbers of 60 file types.
- [Linux Signals](https://xutil.in/linux-signals): SIGTERM, SIGKILL and the others.
- [Exit Codes](https://xutil.in/exit-codes): What 1, 127, 137 and others mean.
- [DNS Record Types](https://xutil.in/dns-record-types): From A and MX to CAA and HTTPS.
- [HTTP Methods](https://xutil.in/http-methods): GET, POST, PUT and their rules.
- [Greek Alphabet](https://xutil.in/greek-alphabet): Letters to copy, with LaTeX and HTML.
- [Git Cheat Sheet](https://xutil.in/git-cheat-sheet): Git commands you can search.
- [Vim Cheat Sheet](https://xutil.in/vim-cheat-sheet): Vim keys you can search.
- [Linux Command Cheat Sheet](https://xutil.in/linux-command-cheat-sheet): Shell commands you can search.
- [AWS ARN Parser](https://xutil.in/arn-parser): Partition, service, region, account and resource of an ARN.
<!-- tools:end -->

---

## 🤝 Contributing

Tool ideas, bug reports and pull requests are welcome. Adding a tool starts with one command:

```bash
npm run new-tool -- --slug my-tool --name "My Tool" --category text
```

[CONTRIBUTING.md](CONTRIBUTING.md) walks through the rest. Issues labelled [good first issue](https://github.com/RohitPModani/xutil/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are small, well-defined tools to start with, and [tool requests](https://github.com/RohitPModani/xutil/issues?q=is%3Aissue+is%3Aopen+label%3A%22tool+request%22) list what people have asked for.

Thanks to everyone who has contributed:

<a href="https://github.com/RohitPModani/xutil/graphs/contributors"><img src="https://contrib.rocks/image?repo=RohitPModani/xutil" alt="Contributors"></a>

---

## 🧰 Tech Stack

- **Frontend:** React + TypeScript + Vite  
- **Styling:** Tailwind CSS, tokens in `src/index.css`  
- **Hosting:** Cloudflare Workers, rebuilt on every push to main. `wrangler.jsonc` pins no trailing slash; `public/_redirects` holds the 308 redirects from old tool URLs (generated from the registry) and `public/_headers` the cache and nosniff headers; `npm run build` prerenders every route into `dist/<tool>/index.html` (`scripts/prerender.mjs`) so crawlers get the full page without running JavaScript  
- **Analytics:** Cloudflare Web Analytics, one beacon tag in `index.html`; visitors and per-tool pageviews at dash.cloudflare.com
- **Self-hosting:** `Dockerfile` builds the site and serves it with nginx (`nginx/default.conf`; the redirects in `nginx/redirects.conf` are generated from the registry)

## 🗂️ How the frontend is organised

- `src/data/tools.ts` — the registry. Every tool is one entry (id, name, category, signature, blurb, SEO key, lazy import). The menus, category pages, search, router, breadcrumb, sitemap and this README's tool list all read from it, so adding a tool is one entry plus one page file.
- `src/ui/` — the primitives every page is built from: `Panel`, `TwoPane`, `Field`, `Input`, `TextArea`, `Select`, `Segmented`, `Output` (read-only result with Copy/Download built in), `KeyValueList`, `Callout`, `Stat`, `FileDrop`, `Dialog`, `Button`.
- `src/components/` — the shell: `Layout`, `Header` (the five section menus on a desktop, the bottom bar on a phone), `Ask` (the search box, on the home page and with ⌘K / Ctrl K from anywhere), `CategoryTiles`, `ToolFrame` (what every tool renders inside: name, neighbouring tools, explainer) and `SpecPage` (form and result of a tool described in `src/specs/`).
- `src/pages/<category>/` — one file per tool. Pages render `<ToolPage id="…">` and compose primitives; synchronous tools compute as you type, so there are no Convert buttons.
- `locales/` — the translations, one file per language. The source stays in English; `scripts/i18n.mjs` puts the translations in while the site is built, once per language, so no page carries text it does not show. [CONTRIBUTING.md](CONTRIBUTING.md#translations) has the details.
- `src/data/asks/` — the searches people type for each tool, one file per language, written by `npm run asks`. The search box reads them beside names and keywords; they load after the page.
- `src/data/groups.ts` — the headings of each category page. They also decide which tools are listed beside a tool.
- `.tastemaker/` — the design lock (palette, type, spacing, motion) and decision log for the current look.
- `scripts/check-*.mjs` — the logic checks (`npm run check`); `scripts/prerender.mjs` and `scripts/generate-sitemap.mjs` run in the build.

## 🧪 Run Locally

```bash
git clone https://github.com/RohitPModani/xutil.git
cd xutil
npm install
npm run dev
```

After a deploy that changes pages, `npm run indexnow` tells Bing and other IndexNow search engines which URLs changed.

---

<a href="https://www.producthunt.com/posts/xutil?embed=true&utm_source=badge-featured&utm_medium=badge&utm_source=badge-xutil" target="_blank"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=969882&theme=light&t=1748242685186" alt="XUtil on Product Hunt" style="width: 250px; height: 54px;" width="250" height="54" /></a>

## 📄 Licence

[MIT](LICENSE) © Rohit P Modani

Two tools load a library under the LGPL-3.0, unchanged and as a file of its own: HEIC to JPG uses [libheif-js](https://www.npmjs.com/package/libheif-js), and the MP3 converters use [@breezystack/lamejs](https://www.npmjs.com/package/@breezystack/lamejs). Each package carries its licence text.
