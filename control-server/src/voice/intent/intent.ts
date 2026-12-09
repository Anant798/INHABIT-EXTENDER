// The voice rules' front door: what voice.service.ts uses. Import "./intent/intent", never a file inside intent/.
// Turns one transcribed sentence into a command, a clarifying question, or a confirmation question, and decides
// whether a sentence was meant for the system at all. Deterministic phrase rules (no LLM), pure functions.
//   vocabulary.ts  the words: items, finishes, colours and moods, models, yes / no / undo, the system's name
//   fuzzy.ts       misheard words: close to a known word -> ask, never act
//   resolve.ts     what a sentence names (items, value) and the catalogue option it means; describe()
//   handle.ts      one sentence + the open question -> reply, action, next question
//   addressed.ts   always-on mic: is this sentence for the system?
export { handle, HELP, type Action, type Pending, type Turn } from "./handle";
export { addressed } from "./addressed";
export { describe } from "./resolve";
