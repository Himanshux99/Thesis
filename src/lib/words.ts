export const ENTRY_WORDS = 250;
export const DESCRIPTION_WORDS = 100;
export const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
export const tooLong = (text: string, max: number) => (countWords(text) > max ? `Use at most ${max} words` : "");
