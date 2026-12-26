# Circuit Counterexample

After downloading and extracting the repository, open the [new workspace](studio/index.html) in your browser. Double R2 and compare the formula with the node voltages. The [original interface](index.html) and [architecture diagram](studio/architecture.html) also open locally.

[中文说明](README.zh-CN.md)

![circuit-counterexample in the browser](docs/preview.jpg)

A formula can agree with one hand-picked circuit even when it uses the wrong resistor. This offline workbench compares a user expression with an independent nodal solution. Adjust a component on the topology diagram, or search a discrete set of single-component changes for an example that separates the two predictions.

## Run and compare

Open **index.html** in a modern browser. There is no build step, server or third-party package. The controls are in Chinese.

1. Both arms of [the divider](example.json) are 1 kΩ. A swapped numerator still gives 1.5 V. Try **全部电阻 ×2**. Both paths still agree. Select R2 and choose **×2** to change only that arm. The formula predicts 1 V, while the nodal solution gives 2 V.
2. Try **找最小单项反例**, guess the direction, then reveal the result. The initial range and tolerance produce a +1% R2 witness. The sweep plot varies only the selected component from −90% to +100% at 2 percentage point intervals. Crossings on the schematic are connected only at filled dots.
3. Load [parallel resistors](parallel.json), [a bridge](bridge.json) or [a single capacitor](rc.json). Edit the netlist, output, formula or search settings and press **按新输入重算**. A failed edit leaves the old solved case on screen with a warning.
4. **保存验算报告** downloads the original inputs, selected changes, node values, residual and any search evidence. Reopening JSON recomputes the selected point. Run the search again to regenerate its evidence. **电路 SVG** saves the current topology.

## Input contract

Use four whitespace-separated columns per line. Component ID, first node, second node and positive value. Comments start with #. IDs start with uppercase R, V or C, followed by up to ten ASCII letters, digits or underscores. Node names use the same character set, up to ten characters. Ground is 0. Limits are 22 components and 18 nodes.

- **voltage** requires one positive DC source from a named input to 0. Measure a different node relative to ground.
- **resistance** uses resistors only. Inject a 1 A test current from ground into the selected port.
- **tau** requires a single capacitor from port to ground. Remove it, suppress the optional independent voltage source, determine the driving-point resistance using a 1 A test, then multiply by the capacitance. The displayed node voltages belong to this test network.

Use SI values. R accepts 1 mΩ–1 GΩ, V accepts 1 μV–1 kV and C accepts 1 fF–10 F as mathematical inputs. Supported suffixes are f, p, n, u/μ/µ, m, k/K, M and G. **M means million and m means milli**. This is a small custom grammar. Do not paste a full SPICE file.

Expressions use component IDs, numeric literals, parentheses, explicit multiplication, +, − (ASCII hyphen), *, / and right-associative ^. No function calls, assignments, code execution or implicit units. Return volts, ohms or seconds.

## Search and implementation

**model.js** parses expressions by recursive descent. The independent nodal solver uses passive star elimination. It stores conductances to fixed voltages separately from links between free nodes. Eliminating a node with total conductance d adds gᵢgⱼ/d to each surviving link. This avoids subtracting nearly equal diagonal terms. Floating islands are rejected.

The solver then recomputes current balance from the original branches. A difference between two large, nearly equal node voltages may lose significant digits even when the requested port value is accurate. The exported `residual` is the maximum absolute current imbalance in A. The `currentPrecisionLimited` flag and on-screen warning identify cases where current reconstruction depends on rounding allowance. Larger unexplained errors stop comparison. The expression differs if its absolute error exceeds the absolute reference times (relative tolerance + 1e−10) plus a 1e−18 SI floor.

To check the conditioning edge case, select resistance mode. Enter `R1 out n 1m` and `R2 n 0 500M` on separate lines, set the port to `out`, formula to `R1 + R2` and tolerance to 0.001%. The reference should agree with 500000000.001 Ω within tolerance. An individual branch current may still trigger a precision warning.

The search first checks the original point. It then tests both signs of 1, 2 and 5 times powers of ten in the chosen percentage range, plus both bounds. Equal step sizes try the selected part first. It returns the first discrepancy and counts skipped trials including divisions by zero and out-of-range values. This is the smallest **tested percentage**, not a continuous optimum.

**view.js** draws the node/branch topology and response curves. **app.js** manages guesses, comparison states and files. **ui.js** provides local input and export helpers.

## Tests and limits

Run `node --test` with Node 20+. Tests cover swapped arms, equivalent parallel expressions, bridge node balance, source suppression, unit errors, expression grammar, excluded points and singular networks. A two-variable counterexample explicitly demonstrates why passing every one-at-a-time test cannot establish identity.

Use this for exercises, reviewing hand calculations and teaching verification. It has no dimension checker, nonlinear devices, automatic schematic recognition or full transient solver. Future versions could add dimension-aware expressions, joint perturbations and a reviewed schematic-to-netlist import flow.
