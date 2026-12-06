import { describe, expect, it } from 'vitest';
import { transpileFtcJava } from '../javaTranspiler';
import { FastFtcShimAdapter } from '../wasmJvmAdapter';
import { SAMPLE_OPMODES } from '../../../data/sampleOpModes';
import { generatePedroJavaCode } from '../../pathing/pedroCodeGen';

describe('FTC Java Transpiler & Pluggable WASM JVM Adapter', () => {
  it('transpiles all built-in FTC Java OpModes cleanly without errors', () => {
    for (const file of SAMPLE_OPMODES) {
      const res = transpileFtcJava(file.code);
      expect(res.success, `${file.name} failed to transpile: ${res.error}`).toBe(true);
      expect(res.opModeType).toBe('LinearOpMode');
      expect(res.jsBody).toContain('await __ftc.waitForStart()');
      expect(res.jsBody).toContain('await __ftc.yieldTick()');
    }
  });

  it('transpiles generated Pedro Pathing 3.0 autonomous Java code cleanly', () => {
    const generated = generatePedroJavaCode([
      {
        id: 'a',
        label: 'A',
        xIn: 20,
        yIn: 20,
        headingDeg: 0,
        ctrlInX: -5,
        ctrlInY: -5,
        ctrlOutX: 10,
        ctrlOutY: 10,
        headingMode: 'tangent',
      },
      {
        id: 'b',
        label: 'B',
        xIn: 70,
        yIn: 80,
        headingDeg: 45,
        ctrlInX: -10,
        ctrlInY: -10,
        ctrlOutX: 5,
        ctrlOutY: 5,
        headingMode: 'linear',
        actionTag: 'shoot_burst',
      },
    ]);
    const res = transpileFtcJava(generated);
    expect(res.success, res.error).toBe(true);
  });

  it('supports iterative OpMode (init + loop) syntax', () => {
    const iterativeJava = `
      @TeleOp(name = "Iterative Test")
      public class IterativeDrive extends OpMode {
          DcMotorEx fl;
          @Override
          public void init() {
              fl = hardwareMap.get(DcMotorEx.class, "frontLeft");
          }
          @Override
          public void loop() {
              double p = -gamepad1.left_stick_y;
              fl.setPower(p);
              telemetry.addData("Pwr", p);
          }
      }
    `;
    const res = transpileFtcJava(iterativeJava);
    expect(res.success, res.error).toBe(true);
    expect(res.opModeType).toBe('OpMode');
    expect(res.jsBody).toContain('await loop()');
  });

  it('reports compile syntax errors cleanly on invalid Java', () => {
    const broken = `
      public class Broken extends LinearOpMode {
          public void runOpMode() {
              double x = (((1 + 2;
          }
      }
    `;
    const res = transpileFtcJava(broken);
    expect(res.success).toBe(false);
    expect(res.error).toBeTruthy();
  });

  it('inspects mounted .jar archive bytecode class counts via WasmJvmAdapter', async () => {
    const adapter = new FastFtcShimAdapter();
    expect(adapter.isReady()).toBe(true);
    const fakeJarBytes = new TextEncoder().encode(
      'PK\x03\x04org/firstinspires/ftc/MyHelper.class\0com/pedropathing/CustomPath.class'
    ).buffer;
    const result = await adapter.loadJar('CustomTeamLib.jar', fakeJarBytes);
    expect(result.classesLoaded).toBe(2);
    expect(adapter.getLoadedJars()).toContain('CustomTeamLib.jar');
  });

  it('transpiles real FTC Java idioms (List<LynxModule>, for-each, Math.toRadians, casts, package-private helpers)', () => {
    const realTeamJava = `
      package org.firstinspires.ftc.teamcode;
      import java.util.List;
      import com.qualcomm.hardware.lynx.LynxModule;
      import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
      import com.qualcomm.robotcore.hardware.DcMotorEx;

      @TeleOp(name="Real Team OpMode")
      public class RealTeamOpMode extends LinearOpMode {
          private static final double MAX_SPEED = 0.85;

          @Override
          public void runOpMode() {
              List<LynxModule> allHubs = hardwareMap.getAll(LynxModule.class);
              for (LynxModule hub : allHubs) {
                  hub.setBulkCachingMode(LynxModule.BulkCachingMode.MANUAL);
              }
              DcMotorEx fl = hardwareMap.get(DcMotorEx.class, "frontLeft");
              double heading = Math.toRadians(90.0);
              int ticks = (int) (heading * 100.0);
              double x = 1.0, y = 2.0;
              waitForStart();
              while (opModeIsActive()) {
                  for (LynxModule hub : allHubs) {
                      hub.clearBulkCache();
                  }
                  fl.setPower(clamp(x - y, -MAX_SPEED, MAX_SPEED));
                  telemetry.addData("Pos", "%.2f", (double) ticks);
                  telemetry.update();
              }
          }

          double clamp(double val, double min, double max) {
              return Math.max(min, Math.min(max, val));
          }
      }
    `;
    const res = transpileFtcJava(realTeamJava);
    expect(res.success, res.error).toBe(true);
    expect(res.jsBody).toContain('for (const hub of allHubs)');
    expect(res.jsBody).toContain('__ftc.toRadians(');
    expect(res.jsBody).toContain('Math.trunc(');
    expect(res.jsBody).toContain('function clamp(');
  });

  it('transpiles ArrayList<>, array initializers, .equals(), System.out.println, and awaits user void helpers', () => {
    const helperJava = `
      @Autonomous(name="Helper Auto")
      public class HelperAuto extends LinearOpMode {
          @Override
          public void runOpMode() {
              double[] targets = {12.0, 24.0};
              String mode = "RED";
              waitForStart();
              if (mode.equals("RED")) {
                  fireBurst(targets[0]);
              }
              System.out.println("Done");
          }

          private void fireBurst(double dist) {
              telemetry.addData("Dist", dist);
              telemetry.update();
              sleep(250);
          }
      }
    `;
    const res = transpileFtcJava(helperJava);
    expect(res.success, res.error).toBe(true);
    expect(res.jsBody).toContain('[12.0, 24.0]');
    expect(res.jsBody).toContain('await fireBurst(');
    expect(res.jsBody).toContain('=== ("RED")');
    expect(res.jsBody).toContain('telemetry.addLine(String(');
  });
});
