import type { Component } from "vue";

export interface ChoiceOption<V extends string> {
  value: V;
  label: string;
  icon?: Component;
}

export interface PaletteSwatch {
  primary: string;
  container: string;
  surface: string;
}

export interface PaletteOption<V extends string> {
  value: V;
  label: string;
  swatch: PaletteSwatch;
}
