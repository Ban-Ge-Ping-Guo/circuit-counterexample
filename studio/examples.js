'use strict';
const examples={
  divider:{
  "mode": "voltage",
  "netlist": "Vin in 0 3\nR1 in out 1k\nR2 out 0 1k",
  "port": "out",
  "formula": "Vin * R1 / (R1 + R2)",
  "tol": 0.1,
  "min": 1,
  "max": 100
},
  parallel:{
  "mode": "resistance",
  "netlist": "R1 out 0 1k\nR2 out 0 2k",
  "port": "out",
  "formula": "1 / (1 / R2 + 1 / R1)",
  "min": 1,
  "max": 100,
  "tol": 0.1
},
  bridge:{
  "mode": "voltage",
  "netlist": "Vin in 0 6\nR1 in out 1k\nR2 out 0 1k\nR3 in b 1k\nR4 b 0 1k\nR5 out b 470",
  "port": "out",
  "formula": "Vin * R2 / (R1 + R2)",
  "min": 1,
  "max": 100,
  "tol": 0.1
},
  rc:{
  "mode": "tau",
  "netlist": "Vin in 0 3\nR1 in out 1k\nR2 out 0 1k\nC1 out 0 100n",
  "port": "out",
  "formula": "R1 * C1 / 2",
  "min": 1,
  "max": 100,
  "tol": 0.1
}
};

