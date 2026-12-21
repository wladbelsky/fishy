'use strict';
/* Generated from project.json by tools/gen_properties.py — do not edit by hand */
const WE_PROPERTIES = {
 "schemecolor": {
  "order": 0,
  "text": "ui_browse_properties_scheme_color",
  "type": "color",
  "value": "0.22 0.35 0.45"
 },
 "camera": {
  "order": 1,
  "text": "Camera",
  "type": "combo",
  "value": "horizon",
  "options": [
   {
    "label": "Horizon and sky",
    "value": "horizon"
   },
   {
    "label": "Isometric",
    "value": "iso"
   }
  ]
 },
 "camerafollow": {
  "order": 2,
  "text": "Camera follows the ship",
  "type": "bool",
  "value": true,
  "condition": "camera.value == 'horizon'"
 },
 "zoom": {
  "order": 3,
  "text": "Zoom, %",
  "type": "slider",
  "min": 50,
  "max": 200,
  "value": 100
 },
 "timemode": {
  "order": 4,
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
    "label": "Cycle",
    "value": "cycle"
   }
  ]
 },
 "fixedhour": {
  "order": 5,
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
  "order": 6,
  "text": "Minutes per full day",
  "type": "slider",
  "min": 1,
  "max": 120,
  "value": 20,
  "condition": "timemode.value == 'cycle'"
 },
 "clouds": {
  "order": 7,
  "text": "Clouds, %",
  "type": "slider",
  "min": 0,
  "max": 200,
  "value": 100
 },
 "weather": {
  "order": 8,
  "text": "Weather",
  "type": "combo",
  "value": "auto",
  "options": [
   {
    "label": "As it comes",
    "value": "auto"
   },
   {
    "label": "Clear",
    "value": "clear"
   },
   {
    "label": "Fair",
    "value": "fair"
   },
   {
    "label": "Overcast",
    "value": "overcast"
   },
   {
    "label": "Rain",
    "value": "rain"
   },
   {
    "label": "Storm",
    "value": "storm"
   },
   {
    "label": "Fog",
    "value": "fog"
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
 "mousesteer": {
  "order": 20,
  "text": "Steer by clicking",
  "type": "bool",
  "value": true
 },
 "shipname": {
  "order": 21,
  "text": "Ship's name",
  "type": "textinput",
  "value": ""
 },
 "savecode": {
  "order": 22,
  "text": "Save code (paste one to load it)",
  "type": "textinput",
  "value": ""
 },
 "compass": {
  "order": 30,
  "text": "Compass",
  "type": "bool",
  "value": true
 },
 "instruments": {
  "order": 31,
  "text": "Telegraph and gauges",
  "type": "bool",
  "value": true
 },
 "catchcard": {
  "order": 32,
  "text": "Catch card",
  "type": "bool",
  "value": true
 },
 "atlas": {
  "order": 33,
  "text": "Atlas of species",
  "type": "bool",
  "value": true
 },
 "awards": {
  "order": 34,
  "text": "Awards and paint",
  "type": "bool",
  "value": true
 },
 "quality": {
  "order": 40,
  "text": "Graphics quality",
  "type": "combo",
  "value": "auto",
  "options": [
   {
    "label": "Auto",
    "value": "auto"
   },
   {
    "label": "Low (30 fps)",
    "value": "low"
   },
   {
    "label": "High",
    "value": "high"
   }
  ]
 },
 "bloom": {
  "order": 41,
  "text": "Bloom",
  "type": "bool",
  "value": true
 }
};
