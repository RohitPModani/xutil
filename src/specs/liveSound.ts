import { BinauralBeats, BpmTapper, DrumMachine, DtmfTones, EarTraining, HearingTest, Metronome, MicTest, NoiseGenerator, Piano, SoundMeter, SpeakerTest, TextToSpeech, ToneGenerator, Tuner, VoiceRecorder } from '../live/sound';
import { live, type Specs } from './engine';

const MIC: [string, string] = ['Does anybody hear me?', 'No. The sound is worked on in this tab and is neither stored nor sent. Close the page and the microphone is off.'];
const ALLOW: [string, string] = ['The microphone does not start. Why?', 'Allow it in the address bar of the browser, and in the privacy settings of macOS, Windows or your phone.'];
const specs: Specs = {
  metronome: live(Metronome, {
    seo: 'Online Metronome with Tap Tempo and Accents',
    intro: 'A steady online metronome from 20 to 300 BPM with stressed first beat, eighths, triplets and sixteenths, tap tempo and keys for hands-free use.',
    how: ['Set the tempo with the slider, the arrow keys or by tapping.', 'Choose the beats in a bar and what sounds between them.', 'Press Start or the space bar.'],
    notes: ['Clicks are handed to the sound card in advance, so they stay exact to a thousandth of a second.', 'Bluetooth headphones delay the sound, but evenly.', 'The Italian names are rough ranges.'],
    faq: [['How do I practise a fast passage?', 'Start at a tempo without mistakes and go up by 2 to 5 BPM.'], ['What are 6/8 bars?', 'Choose 2 beats with triplets, or 6 beats.'], ['Does it go on in the background?', 'Yes.']],
  }),
  'bpm-tapper': live(BpmTapper, {
    seo: 'BPM Tapper: Tap Tempo Counter Online',
    intro: 'Tap along with a song on a key or the screen and read its tempo in beats per minute, with half and double, from as few as four taps.',
    how: ['Play the music and tap to the beat with any letter key or on the field.', 'After 8 to 16 taps the number settles.', 'Pause for 3 seconds to start with another song.'],
    notes: ['The middle of all gaps counts, so a single slip does no harm.', 'With 16 steady taps the result is usually within 1 BPM.', 'Tap every beat, not only the first of each bar.'],
    faq: [['Can the tempo be found from the file?', 'Yes, with the BPM detector.'], ['Which tempi are usual?', 'Hip hop 80 to 100, house 120 to 130, drum and bass 165 to 180.'], ['Why do I get twice the number?', 'You tapped the eighths. Take the half value.']],
  }),
  'tone-generator': live(ToneGenerator, {
    seo: 'Tone Generator: Any Frequency, 1 Hz to 20 kHz',
    intro: 'Play a pure tone at any frequency from 1 to 20,000 Hz as sine, square, triangle or sawtooth, on both sides or one, to test speakers and hearing.',
    how: ['Set the frequency with the slider or type it.', 'Choose the wave and the side.', 'Start quietly and press Play or the space bar.'],
    notes: ['Laptop and phone speakers hardly play anything below 200 Hz.', 'Square and sawtooth contain overtones and sound sharper.', 'The note name uses A4 = 440 Hz.'],
    faq: [['Is it dangerous?', 'Loud tones can harm ears and tweeters, also when you hardly hear them. Keep the volume low.'], ['Can it clean a phone speaker of water?', 'A loud tone near 165 Hz may shake out drops. It does not dry the phone.'], ['Is 528 Hz special?', 'There is no good evidence for healing effects.']],
  }),
  'noise-generator': live(NoiseGenerator, {
    seo: 'White Noise Generator: Pink, Brown and Rain',
    intro: 'Play white, pink or brown noise or a rain-like sound to sleep, focus or cover chatter, with a sleep timer and swelling like waves, also offline.',
    how: ['Choose a colour and press Play.', 'Set the volume just loud enough to cover what disturbs you.', 'Let it stop by itself after a time if you like.'],
    notes: ['Pink falls by 3 dB per octave and sounds even, like rain. Brown falls by 6 dB and rumbles like a waterfall.', 'White contains all tones equally and seems bright.', 'The sound is made on your device and never repeats its pattern in an audible way.'],
    faq: [['Which one is best for sleep?', 'Many people prefer pink or brown. The evidence is thin, so go by what you like.'], ['Is it safe for babies?', 'Keep it quiet, at most 50 dB, and far from the bed.'], ['Does it use data?', 'No, nothing is streamed.']],
  }),
  'binaural-beat-generator': live(BinauralBeats, {
    seo: 'Binaural Beats Generator: Set Beat and Tone',
    intro: 'Make binaural beats from 0.5 to 40 Hz with your own base tone: each ear gets a slightly different frequency, and the brain hears the difference.',
    how: ['Put on headphones.', 'Choose the beat and a base tone that you find pleasant.', 'Press Play at a low volume.'],
    notes: ['The names of the ranges come from brain waves measured in sleep and waking.', 'Studies of an effect on mood or focus disagree. Think of it as a sound to try.', 'Base tones of 200 to 400 Hz give the clearest beats.'],
    faq: [['Why do I need headphones?', 'The two tones must reach one ear each. Otherwise they mix in the air.'], ['Is it dangerous?', 'Not at low volume. People with epilepsy should ask their doctor first.'], ['Can I save it as a file?', 'Not here.']],
  }),
  'speaker-test': live(SpeakerTest, {
    seo: 'Speaker Test: Left, Right, Bass and Treble',
    intro: 'Check speakers and headphones in seconds: play a tone on the left, the right or both, and sweep through bass and treble to hear gaps and rattling.',
    how: ['Press Left and Right and listen where the tone comes from.', 'Play the bass sweep and notice when it becomes audible.', 'Listen for rattling, humming and holes in the full sweep.'],
    notes: ['If the sides are swapped, the plugs or headphones are the wrong way round.', 'Small speakers start at 150 to 300 Hz, good headphones at 20.', 'If both sides sound the same everywhere, the device may be set to mono.'],
    faq: [['I hear only one side. What now?', 'Check the balance in the sound settings, then try another cable or device.'], ['Why do I hear nothing at the end of the sweep?', 'Most adults hear up to 14 or 17 kHz.'], ['Is the sweep bad for speakers?', 'Not at normal volume.']],
  }),
  'hearing-test': live(HearingTest, {
    seo: 'Hearing Test: What Is the Highest Tone You Hear?',
    intro: 'Find the highest and the lowest tone you can hear: a tone glides through the range and you press a button when you hear it. Takes half a minute.',
    how: ['Put on headphones, press “Set the volume” and choose a comfortable level.', 'Press “Highest tone” and then the button as soon as you hear something.', 'Do the same for the lowest tone.'],
    notes: ['High tones fade with age, about 1 kHz for every five years from 25 on.', 'Your headphones and sound card set limits too, often near 18 kHz.', 'Do it twice. The results should lie close together.'],
    faq: [['Is this a medical test?', 'No. If you hear badly or have ringing in the ears, see a doctor. A sudden loss is urgent.'], ['Why do young people hear a whining I do not?', 'Some devices whistle above 16 kHz, which many adults no longer hear.'], ['Can hearing be trained back?', 'No, but it can be protected from noise.']],
  }),
  'text-to-speech': live(TextToSpeech, {
    seo: 'Text to Speech: Read Text Aloud in the Browser',
    intro: 'Have any text read aloud by the voices on your device, with speed and pitch you choose and the spoken word marked, free and without a word limit.',
    how: ['Paste your text and choose a voice.', 'Set speed and pitch.', 'Press Read aloud and follow the marked words.'],
    notes: ['The voices belong to your system. More can be added in the settings of Windows, macOS, Android and iOS.', 'Voices that need the internet are hidden until you ask for them, since they send the text to the maker of the browser.', 'Listening is a good way to find mistakes in your own texts.'],
    faq: [['Can I save it as an MP3?', 'No, browsers do not allow it for these voices.'], ['Is my text uploaded?', 'Not with the voices shown at first. They speak on your device.'], ['Why are there few voices?', 'Your system has only those. Edge offers many more online.']],
  }),
  'microphone-test': live(MicTest, {
    seo: 'Microphone Test: Check Your Mic Online',
    intro: 'Test your microphone before a call: see the wave and the level, hear a four-second recording of yourself, and find out which device is in use.',
    how: ['Press the button and allow the microphone.', 'Speak normally and watch the bar.', 'Record four seconds and listen to them.'],
    notes: ['The bar should reach about two thirds when you speak and never turn red.', 'The name of the device shows whether the headset or the laptop is used.', 'Here the browser reduces noise as it does in calls.'],
    faq: [ALLOW, MIC, ['It works here but not in the call. Why?', 'Choose the same device in the settings of the meeting program.']],
  }),
  'voice-recorder': live(VoiceRecorder, {
    seo: 'Voice Recorder: Record Audio Online, Free',
    intro: 'Record your voice or an instrument in the browser, listen to each take and save it as a file or WAV. No upload, no account and no time limit.',
    how: ['Press Record and allow the microphone.', 'Press Stop at the end. Each take appears in the list.', 'Save what you want to keep.'],
    notes: ['Switch off noise reduction for music, since it swallows held notes.', 'WAV is larger and opens everywhere. The other format is smaller.', 'An hour takes about 60 MB in the small format.'],
    faq: [MIC, ALLOW, ['Can I cut the recording?', 'Yes, with the audio trimmer. The silence remover shortens pauses.']],
  }),
  'instrument-tuner': live(Tuner, {
    seo: 'Online Tuner: Guitar, Bass, Ukulele, Violin',
    intro: 'Tune guitar, bass, ukulele, violin, cello and more with your microphone, or hear the right note for each string, with A4 from 400 to 480 Hz.',
    how: ['Choose the instrument and turn on the microphone.', 'Play one string and let it ring.', 'Turn the peg until the mark is in the middle and green.'],
    notes: ['It is green within 5 cents, a twentieth of a semitone.', 'Pitch is found with the YIN method on 85 to 93 milliseconds of sound.', 'Tune upwards: if a string is too high, go below the note first.'],
    faq: [MIC, ['It shows the wrong string. Why?', 'The nearest string is shown. If yours is far off, choose “Any note”.'], ['What is 432 Hz?', 'A slightly lower tuning that some like. Set A4 to 432.']],
  }),
  'sound-level-meter': live(SoundMeter, {
    seo: 'Decibel Meter: Measure Noise with Your Mic',
    intro: 'Measure how loud it is with your microphone: level now, average and loudest value in decibels, with a curve of the last 20 seconds. No app needed.',
    how: ['Press Measure and allow the microphone.', 'Hold the device where your ears are.', 'If you have a real meter, set the correction once.'],
    notes: ['Browsers do not know how sensitive a microphone is, so the number can be 10 dB off without correction.', 'Differences between two places are more reliable than the number itself.', 'All tones count equally here (dB Z), not weighted like hearing (dB A).'],
    faq: [MIC, ['When is noise harmful?', 'From about 85 dB for eight hours. Every 3 dB more halves the safe time.'], ['Can I use it as proof?', 'No. That needs a calibrated meter.']],
  }),
  'virtual-piano': live(Piano, {
    seo: 'Virtual Piano: Play with Your Keyboard',
    intro: 'Play a piano, organ or synthesizer on the keys of your computer or by touch, over two octaves at a time, with note names for beginners.',
    how: ['Play with the keys A to P. The black notes are in the row above.', 'Change the octave with Z and X.', 'Choose another sound if you like.'],
    notes: ['The home row holds the white keys from C.', 'Chords work, but some keyboards pass on only three keys at once.', 'On touch screens, use several fingers.'],
    faq: [['Can I learn piano with it?', 'Notes and chords, yes. For touch and loudness you need real keys.'], ['Is there a delay?', 'Only a few milliseconds with speakers, but much more with Bluetooth.'], ['Can I record it?', 'Not here.']],
  }),
  'drum-machine': live(DrumMachine, {
    seo: 'Drum Machine Online: 16-Step Beat Maker',
    intro: 'Make beats with a 16-step drum machine: seven sounds, tempo, swing and patterns for rock, house, hip hop and bossa nova to start from.',
    how: ['Choose a pattern and press Play or the space bar.', 'Click steps on and off while it runs.', 'Change the tempo and add swing.'],
    notes: ['Each row is a sound and each column a sixteenth of one bar.', 'Swing delays every second sixteenth.', 'All sounds are made by calculation, so there are no licences to mind.'],
    faq: [['Is my beat saved?', 'Yes, in this browser, until you change it.'], ['Can I use the beats in my songs?', 'Yes, freely.'], ['Can I export it?', 'Not as a file. You can record it with a program for system sound.']],
  }),
  'dtmf-tone-generator': live(DtmfTones, {
    seo: 'DTMF Tone Generator: Phone Keypad Sounds',
    intro: 'Play the dual tones of a telephone keypad, single keys or a whole number with pauses, and see the two frequencies behind each key.',
    how: ['Click the keys or type digits, * and #.', 'Enter a number and play it in one go.', 'Add commas for pauses of one second.'],
    notes: ['Each key is the sum of a low and a high tone, as set by ITU-T Q.23.', 'The keys A to D exist in the standard but not on normal phones.', 'Tones last 100 ms with pauses of 80, which every exchange understands.'],
    faq: [['Can I dial with it?', 'Holding the speaker to an old landline phone may work. Mobiles do not listen.'], ['What does DTMF mean?', 'Dual-tone multi-frequency.'], ['Which keys use 1,633 Hz?', 'Only A, B, C and D.']],
  }),
  'ear-training': live(EarTraining, {
    seo: 'Ear Training: Learn to Hear Intervals',
    intro: 'Train your ear for music: two notes sound and you name the interval, upwards, downwards or together, from three easy ones to all twelve.',
    how: ['Choose a level and press Start.', 'Listen, sing the notes and choose the interval.', 'Go to the next level when nine of ten are right.'],
    notes: ['Songs help: a fourth begins “Here Comes the Bride”, a fifth “Twinkle, Twinkle”.', 'Five minutes a day do more than an hour a week.', 'The starting note changes, so you learn distances and not pitches.'],
    faq: [['Do I need perfect pitch?', 'No. Intervals are relative pitch, which nearly everyone can learn.'], ['What is a tritone?', 'Six semitones, exactly half an octave, with a tense sound.'], ['What comes after intervals?', 'Chords and short melodies.']],
  }),
};
export default specs;
