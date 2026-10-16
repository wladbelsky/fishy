'use strict';
/* Generated from project.json by tools/gen_properties.py — do not edit by hand */
const WE_PROPERTIES = {
 "schemecolor": {
  "order": 0,
  "text": "ui_browse_properties_scheme_color",
  "type": "color",
  "value": "0.22 0.35 0.45"
 },
 "timemode": {
  "order": 1,
  "text": "Time of day",
  "type": "combo",
  "value": "real",
  "options": [
   {
    "label": "PC system clock",
    "value": "real"
   },
   {
    "label": "Fixed hour",
    "value": "fixed"
   },
   {
    "label": "Cycle continuously",
    "value": "cycle"
   }
  ]
 },
 "fixedhour": {
  "order": 2,
  "text": "Fixed hour",
  "type": "slider",
  "min": 0,
  "max": 24,
  "value": 18,
  "fraction": true,
  "precision": 1,
  "condition": "timemode.value == 'fixed'"
 },
 "cycleminutes": {
  "order": 3,
  "text": "Minutes per full day",
  "type": "slider",
  "min": 1,
  "max": 120,
  "value": 20,
  "condition": "timemode.value == 'cycle'"
 },
 "pixelheight": {
  "order": 4,
  "text": "Pixel size",
  "type": "combo",
  "value": "270",
  "options": [
   {
    "label": "Chunky (320x180)",
    "value": "180"
   },
   {
    "label": "Classic 16-bit (480x270)",
    "value": "270"
   },
   {
    "label": "Fine (640x360)",
    "value": "360"
   }
  ]
 },
 "audiosensitivity": {
  "order": 10,
  "text": "Audio sensitivity, %",
  "type": "slider",
  "min": 20,
  "max": 300,
  "value": 100
 },
 "audioreactivity": {
  "order": 11,
  "text": "How much music moves the world, %",
  "type": "slider",
  "min": 0,
  "max": 200,
  "value": 100
 },
 "bite": {
  "order": 20,
  "text": "Fish bite",
  "type": "bool",
  "value": true
 },
 "bitefrequency": {
  "order": 21,
  "text": "Bite frequency",
  "type": "slider",
  "min": 1,
  "max": 10,
  "value": 5,
  "condition": "bite.value == true"
 },
 "showcatchlog": {
  "order": 22,
  "text": "Catch log (click the chest on the boat)",
  "type": "bool",
  "value": true,
  "condition": "bite.value == true"
 },
 "savecatch": {
  "order": 23,
  "text": "Remember the catch between sessions",
  "type": "bool",
  "value": true,
  "condition": "bite.value == true"
 },
 "fireflies": {
  "order": 30,
  "text": "Fireflies at night",
  "type": "slider",
  "min": 0,
  "max": 200,
  "value": 100
 },
 "clouds": {
  "order": 31,
  "text": "Clouds",
  "type": "slider",
  "min": 0,
  "max": 200,
  "value": 100
 },
 "birds": {
  "order": 32,
  "text": "Birds",
  "type": "bool",
  "value": true
 },
 "train": {
  "order": 33,
  "text": "Lakeside train",
  "type": "bool",
  "value": true
 },
 "reflections": {
  "order": 34,
  "text": "Water reflections",
  "type": "bool",
  "value": true
 },
 "mirror": {
  "order": 35,
  "text": "Mirror-smooth reflections",
  "type": "bool",
  "value": true
 },
 "parallax": {
  "order": 36,
  "text": "Mouse parallax, %",
  "type": "slider",
  "min": 0,
  "max": 200,
  "value": 100
 },
 "fpslimit": {
  "order": 40,
  "text": "FPS limit",
  "type": "slider",
  "min": 15,
  "max": 60,
  "value": 30
 }
};
