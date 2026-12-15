// Sagittal-plane numbers taken from the Rajagopal et al. (2016) full-body model, as distributed in
// opensim-org/opensim-models Models/Rajagopal/Rajagopal2016.osim (commit d9b05d4). Metres and kilograms,
// x forward, y up, in each body's own frame, all coordinates at zero (upright). Out-of-plane (z) values dropped.
// Simplifications: the knee is a pin at the femur offset (the model's coupled knee translations are ignored);
// left and right sides are equal, so two-sided masses are doubled.
//
// Licence of the source model ("MIT Use Agreement", https://simtk.org/projects/full_body):
// Copyright (c) 2015, Stanford University. Permission is hereby granted, free of charge, to any person obtaining
// a copy of this software and associated documentation files (the "Software"), to deal in the Software without
// restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute,
// sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do
// so, subject to the following conditions: The above copyright notice and this permission notice shall be
// included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT
// WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
// LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
// FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

export const SOURCE = 'Rajagopal et al. 2016, opensim-models d9b05d4 Models/Rajagopal/Rajagopal2016.osim (MIT Use Agreement)';

export const R16 = Object.freeze({
  totalMass: 75.337,
  // joint offsets
  hipInPelvis: [-0.056276, -0.07849],
  backInPelvis: [-0.1007, 0.0815],
  kneeInFemur: [-0.00809, -0.40796],
  kneeInTibia: [-0.0080895, -0.0035348],
  ankleInTibia: [-0.01, -0.4],
  subtalarInTalus: [-0.04877, -0.04195],
  mtpInCalcn: [0.1788, -0.002],
  shoulderInTorso: [0.003155, 0.3715], // acromial joint
  elbowInHumerus: [0.013144, -0.286273],
  radioulnarInUlna: [-0.006727, -0.013007],
  wristInRadius: [-0.008797, -0.235841],
  // masses (one side) and centres of mass in each body's frame
  pelvis: { m: 11.777, com: [-0.0707, 0] },
  torso: { m: 26.8266, com: [-0.03, 0.32] },
  femur: { m: 9.3014, com: [0, -0.17] },
  patella: { m: 0.0862, com: [0.0018, 0.0264] },
  tibia: { m: 3.7075, com: [0, -0.1867] },
  talus: { m: 0.1, com: [0, 0] },
  calcn: { m: 1.25, com: [0.1, 0.03] },
  toes: { m: 0.2166, com: [0.0346, 0.006] },
  humerus: { m: 2.0325, com: [0, -0.164502] },
  ulna: { m: 0.6075, com: [0, -0.120525] },
  radius: { m: 0.6075, com: [0, -0.120525] },
  hand: { m: 0.4575, com: [0, -0.068095] },
  // coordinate ranges in the model (degrees), not population norms
  range: { hipFlexion: [-30, 120], kneeFlexion: [0, 120], ankle: [-40, 30] },
});
