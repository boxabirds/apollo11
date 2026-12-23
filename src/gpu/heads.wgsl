// Written by scripts/heads.py from models/heads.json. Do not edit.
// Eye centres and radii in metres, then linear colours: skin and stubble,
// hair and its share of grey, brows and strength of lines, iris and skin map,
// heights of the hairline from the middle of the forehead to the temple, share
// thinned on top, strength of the hair's colour in the scalp, and 1 for a crop, then how far the brows are
// moved up in metres, how full they are, how far out the hair of the temple begins, and 1 where the skin map
// is from photographs of the man himself, which have his brows, beard, freckles and hair in them.
struct Head{left:vec4f,right:vec4f,skin:vec4f,hair:vec4f,brow:vec4f,iris:vec4f,line:vec4f,crown:vec4f,arch:vec4f}
const headLidRange=1.1;
const headLiftRange=0.4; // of the distance from the level axis of an eye, in the fourth byte of the normal
const headCount=6;
const heads=array<Head,headCount>(
  Head(vec4f(0.0314398,0.175115,0.079251,0.0115973),vec4f(-0.0325602,0.175115,0.079251,0.0116747),vec4f(0.445,0.25,0.181,0.5),vec4f(0.085,0.057,0.037,0.03),vec4f(0.13,0.072,0.056,0.95),vec4f(0.068,0.079,0.1,0),vec4f(0.262,0.261,0.254,0.236),vec4f(0.178,0,0.9,0),vec4f(-0.0087,0.25,0.064,1)),
  Head(vec4f(0.0314262,0.173214,0.0807463,0.0117856),vec4f(-0.0331738,0.173214,0.0807463,0.0116203),vec4f(0.455,0.274,0.202,0.95),vec4f(0.05,0.034,0.026,0.02),vec4f(0.045,0.027,0.019,0.95),vec4f(0.113,0.082,0.063,1),vec4f(0.262,0.259,0.247,0.23),vec4f(0.176,0,0.9,0),vec4f(-0.0095,0.7,0.0635,1)),
  Head(vec4f(0.0309825,0.173992,0.0764374,0.0149095),vec4f(-0.0308585,0.173608,0.0765626,0.0141872),vec4f(0.485,0.295,0.237,0.5),vec4f(0.17,0.122,0.088,0.42),vec4f(0.2,0.134,0.113,1),vec4f(0.142,0.149,0.16,2),vec4f(0.258,0.265,0.263,0.234),vec4f(0.178,0.25,0.9,1),vec4f(-0.0118,0.65,0.067,1)),
  Head(vec4f(0.0320001,0.1754,0.0765,0.0115913),vec4f(-0.0317782,0.1754,0.0765,0.0115989),vec4f(0.475,0.292,0.214,0.55),vec4f(0.06,0.05,0.042,0.5),vec4f(0.075,0.062,0.052,1),vec4f(0.1,0.13,0.155,6),vec4f(0.256,0.258,0.26,0.244),vec4f(0.222,0,0.8,0),vec4f(-0.011,0.75,1,0)),
  Head(vec4f(0.0292223,0.1754,0.0765,0.0105653),vec4f(-0.0292223,0.1754,0.0765,0.0105847),vec4f(0.495,0.33,0.25,0.35),vec4f(0.17,0.105,0.052,0),vec4f(0.13,0.082,0.045,0.3),vec4f(0.075,0.095,0.06,3),vec4f(0.244,0.246,0.248,0.232),vec4f(0.21,0,0.8,1),vec4f(-0.0085,0.49,1,0)),
  Head(vec4f(0.0316192,0.1754,0.0765,0.0114085),vec4f(-0.031668,0.1754,0.0765,0.0114085),vec4f(0.36,0.208,0.135,0.85),vec4f(0.02,0.014,0.011,0.12),vec4f(0.022,0.015,0.012,0.7),vec4f(0.038,0.021,0.012,5),vec4f(0.248,0.25,0.252,0.236),vec4f(0.214,0,0.8,0),vec4f(-0.0105,0.81,1,0)),
);
