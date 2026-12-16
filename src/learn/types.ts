/** Paragraphs use $...$ for inline TeX, or $$...$$ alone for a displayed equation.
 * A photo is a local, credited catalog image. Keep the archive link with it. */
export interface Photo { file:string; label?:string; caption:string; credit:string; url:string }
export interface Reference { label:string; url:string }
export interface Article {
  title:string
  category:string
  plain:string[]
  technical:string[]
  sources:Reference[]
  photo?:Photo
  alternatives?:Array<Photo&{label:string}>
  related?:string[]
  model?:string
}
export type Library=Record<string,Article>
