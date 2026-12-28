import { AlarmClock, Breathing, ChessClock, CountdownTimer, EventCountdown, IntervalTimer, MultiTimer, OnlineClock, Pomodoro, Stopwatch, WorldClock } from '../live/clocks';
import { live, type Specs } from './engine';

const OPEN: [string, string] = ['Does it go on when I switch tabs?', 'Yes. The time is worked out from the clock of your device, not by counting, so nothing is lost in a hidden tab.'];
const specs: Specs = {
  stopwatch: live(Stopwatch, {
    seo: 'Online Stopwatch with Laps and Split Times',
    intro: 'A stopwatch with laps to a hundredth of a second, the fastest and slowest lap marked, that keeps running when you reload or close the page.',
    how: ['Press Start, or the space bar.', 'Press Lap or L at each round.', 'Stop it and copy the laps as a table.'],
    notes: ['The start is stored as a moment in time, so a reload does not disturb it.', 'Your own reaction adds about 0.2 seconds at each end. For races, that matters more than the hundredths.', 'The time is also shown in the browser tab.'],
    faq: [OPEN, ['Can I time several people?', 'Press Lap when each one comes in. The column “Total” holds their times.'], ['How do I export the laps?', '“Copy laps” gives a table you can paste into a spreadsheet.']],
  }),
  'countdown-timer': live(CountdownTimer, {
    seo: 'Online Timer: Countdown with Alarm Sound',
    intro: 'Set a timer for minutes, hours or seconds and hear an alarm at the end, with full screen for classrooms and meetings and quick buttons to start.',
    how: ['Choose a time, or press one of the buttons such as 5 min.', 'Press Start, or the space bar.', 'At the end it rings and says that time is up.'],
    notes: ['The alarm is planned when you start, so it rings on time even in a hidden tab.', 'The screen stays on while the timer runs, where the browser allows it.', 'Sound and volume follow your device, so test it once.'],
    faq: [OPEN, ['It did not ring. Why?', 'The tab was closed, the computer slept, or the sound was off.'], ['Can I run several timers?', 'Yes, with the page for multiple timers.']],
  }),
  'pomodoro-timer': live(Pomodoro, {
    seo: 'Pomodoro Timer: Focus and Break Rounds',
    intro: 'A Pomodoro timer with 25 minutes of focus and 5 of break, a long break after four rounds, your own times and a count of rounds finished today.',
    how: ['Pick one task and press Start.', 'Work until it rings, then take the break. The next step starts by itself.', 'After four rounds comes the long break.'],
    notes: ['Francesco Cirillo thought of the method in the late 1980s, with a kitchen timer shaped like a tomato.', 'All four times can be changed before you start.', 'The count of today is kept in this browser only.'],
    faq: [OPEN, ['Is 25 minutes best?', 'It is a good start. Many people prefer 50 and 10 for deep work.'], ['What if I am interrupted?', 'Pause for something short. For anything longer, reset and start the round anew.']],
  }),
  'interval-timer': live(IntervalTimer, {
    seo: 'Interval Timer: HIIT, Tabata, Boxing, EMOM',
    intro: 'An interval timer for workouts with work, rest, rounds and sets, beeps before each change, presets for Tabata, HIIT, EMOM and boxing, and full screen.',
    how: ['Choose a preset or set work, rest, rounds and sets.', 'Press Start and get ready.', 'High tones mean work, low tones rest. Three short beeps count down to each change.'],
    notes: ['Tabata is 8 rounds of 20 seconds work and 10 seconds rest: 4 minutes in all.', 'EMOM means “every minute on the minute”.', 'The screen stays on during the workout, where the browser allows it.'],
    example: 'Work 20, rest 10, 8 rounds, 10 to get ready\n4:00 in all',
    faq: [OPEN, ['Why is there no rest after the last round?', 'The workout ends there, or the longer break between sets begins.'], ['Does my music stop?', 'On computers no. Some phones make it quieter for a moment.']],
  }),
  'online-clock': live(OnlineClock, {
    seo: 'Online Clock: Full Screen Digital and Analogue',
    intro: 'A large clock for your screen, digital or with hands, in 12 or 24 hours, with seconds and date, for classrooms, exams, stages and meetings.',
    how: ['Choose the look with the boxes below the clock.', 'Press Full screen for a wall clock.', 'Leave it with Esc.'],
    notes: ['It shows the time of your device, which phones and computers set by internet time.', 'Your choice of look is kept for the next visit.', 'It works offline.'],
    faq: [['How exact is it?', 'As exact as the clock of your device, normally within a tenth of a second.'], ['Can I see other cities?', 'Yes, with the world clock.'], ['Does the screen stay on?', 'Use the page that keeps the screen awake, or change the setting of your computer.']],
  }),
  'world-clock': live(WorldClock, {
    seo: 'World Clock: Time in Several Cities at Once',
    intro: 'See the time in the cities you choose side by side, how far ahead or behind they are, who is at work or asleep, and move the time to plan a call.',
    how: ['Type a city and add it.', 'Move the slider to see another time in all cities at once.', 'Remove a city with the cross.'],
    notes: ['Summer time is taken into account, also for moments you choose with the slider.', 'The list holds the main city of each time zone. For others, add the largest one nearby.', 'Your cities are kept in this browser.'],
    faq: [['Why are some offsets not whole hours?', 'India is at 5:30, Nepal at 5:45 and parts of Australia at 9:30.'], ['How do I find a time that suits everybody?', 'The meeting time planner shows the hours that overlap.'], ['Where does the time come from?', 'From your device and the time zone data in your browser.']],
  }),
  'chess-clock': live(ChessClock, {
    seo: 'Chess Clock Online with Increment and Delay',
    intro: 'A chess clock for two players with increment or delay, move counter and presets for bullet, blitz and rapid, on one phone, tablet or computer.',
    how: ['Choose minutes and seconds for each move.', 'The player who does not begin presses their side. That starts the clock of the other.', 'After each move, press your own side.'],
    notes: ['On a phone, lay it between you: one half is turned round.', 'With Fischer, seconds are added after each move. With a delay, the first seconds of each move are free.', 'Below 20 seconds, tenths are shown.'],
    faq: [['What does 10 + 5 mean?', '10 minutes for the game and 5 more seconds after every move.'], ['Can I use it for other games?', 'Yes, for Go, Scrabble or debates just as well.'], ['Does the screen go dark?', 'No, it stays on while the clock runs, where the browser allows it.']],
  }),
  'event-countdown': live(EventCountdown, {
    seo: 'Event Countdown: Days until Any Date',
    intro: 'Count the days, hours, minutes and seconds until a birthday, holiday, exam or launch, or since something happened, in large numbers on full screen.',
    how: ['Enter a name and choose date and time.', 'The countdown starts at once and is there again on your next visit.', 'Press Full screen to show it to others.'],
    notes: ['After the moment has passed, it counts how long ago it was.', '“Sleeps” are counted by calendar days.', 'The date is kept in this browser and sent nowhere.'],
    faq: [['How do I count working days?', 'The tool for days between two dates can leave out weekends.'], ['Which time zone counts?', 'That of your device.'], ['Can I have more than one?', 'One at a time. Open another browser or profile for a second.']],
  }),
  'alarm-clock': live(AlarmClock, {
    seo: 'Online Alarm Clock for Your Browser',
    intro: 'Set an alarm in your browser: choose a time, hear it ring until you stop it, or snooze for five minutes. No app, no account and nothing to install.',
    how: ['Choose the time and press Set alarm.', 'Test the sound and the volume.', 'Leave the tab open. When it rings, stop it or take 5 more minutes.'],
    notes: ['If the time has passed today, it rings tomorrow.', 'It cannot wake a computer that sleeps. Plug it in and turn off sleep.', 'The time left is shown in the browser tab.'],
    faq: [['Can I trust it in the morning?', 'For something important use your phone as well. A browser can crash or update itself.'], ['Does it ring with headphones plugged in?', 'Only in the headphones.'], ['Will it ring if the tab is in the background?', 'Yes, as long as it is open.']],
  }),
  'multiple-timers': live(MultiTimer, {
    seo: 'Multiple Timers at Once: Kitchen and Lab',
    intro: 'Run several named timers at the same time, for cooking, laboratory work or games, each with pause, reset and one more minute, and an alarm for each.',
    how: ['Give the timer a name and the minutes, and press Start.', 'Add as many as you need.', 'The one that is done turns red and rings.'],
    notes: ['Minutes can have decimals: 2.5 is two and a half.', 'Timers go on after a reload, since their end is stored as a time.', '“+1 min” also works while a timer runs.'],
    faq: [OPEN, ['How long do eggs take?', 'About 6 minutes for soft, 8 for creamy and 10 for hard, from boiling water.'], ['Is there a limit?', 'Up to 99 hours each, and as many as fit on your screen.']],
  }),
  'breathing-exercise': live(Breathing, {
    seo: 'Breathing Exercise: Box, 4-7-8 and Even',
    intro: 'Follow a growing and shrinking circle to breathe slowly: box breathing, 4-7-8 or an even rhythm, for calm before sleep, exams or a hard talk.',
    how: ['Choose a pattern and press Start.', 'Breathe in through the nose while the circle grows.', 'Go on for two to five minutes, or as long as it feels good.'],
    notes: ['A longer breath out than in slows the heart for most people.', 'Box breathing is taught to soldiers and nurses for staying calm.', 'Slow breathing of 5 to 6 breaths a minute is the best studied kind.'],
    faq: [['I feel dizzy. What now?', 'Stop and breathe normally. Take smaller breaths next time.'], ['Is it a treatment?', 'No. It can help you relax. For panic attacks or lung disease, talk to a doctor.'], ['How often should I do it?', 'A few minutes every day do more than one long session.']],
  }),
};
export default specs;
