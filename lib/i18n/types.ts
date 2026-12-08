import type { en } from './en';

type DeepString<T> = { [K in keyof T]: T[K] extends string ? string : DeepString<T[K]> };

/** Shape every language must provide. */
export type Dict = DeepString<typeof en>;

type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

/** A translation key such as "home.startWorkout". */
export type TKey = Paths<Dict>;

/** Keys that have _one / _other plural forms (without the suffix). */
export type PluralKey = TKey extends infer K ? (K extends `${infer B}_one` ? B : never) : never;
