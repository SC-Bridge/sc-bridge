// Tiles and rows show at most four key numbers; more is a page bug, so the
// extra ones are dropped and logged.
export const MAX_KEY_NUMBERS = 4

export function firstKeyNumbers(numbers = [], where) {
  if (numbers.length > MAX_KEY_NUMBERS) {
    console.warn(`${where}: ${numbers.length} key numbers given, showing the first ${MAX_KEY_NUMBERS}`)
  }
  return numbers.slice(0, MAX_KEY_NUMBERS)
}
