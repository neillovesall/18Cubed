import { describe, expect, it } from 'vitest';
import { analyzeFtcJavaSource } from '../javaCompilerCheck';
import { SAMPLE_OPMODES } from '../../../data/sampleOpModes';
import { buildAutoHardwareMap } from '../../physics/hardwareSim';
import { useCadStore } from '../../../store/useCadStore';

const DEFAULT_ROBOT_HW = buildAutoHardwareMap(
  useCadStore.getState().parts,
  'rev_standard'
).entries;

describe('Real Java 17/21 Compiler & FTC Semantic Validator (java-parser)', () => {
  it('validates all built-in FTC sample OpModes with zero compiler errors', () => {
    for (const file of SAMPLE_OPMODES) {
      const report = analyzeFtcJavaSource(file.code, DEFAULT_ROBOT_HW);
      const errors = report.diagnostics.filter((d) => d.severity === 'error');
      expect(errors, `${file.name} had unexpected errors: ${JSON.stringify(errors)}`).toHaveLength(0);
      expect(report.valid).toBe(true);
      expect(report.opModeType).toBe('LinearOpMode');
    }
  });

  it('catches real Java syntax errors (missing semicolon, unmatched brace) with exact line numbers', () => {
    const missingSemi = `package org.firstinspires.ftc.teamcode;
import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;

@TeleOp(name="Broken")
public class Broken extends LinearOpMode {
    @Override
    public void runOpMode() {
        double speed = 0.85
        waitForStart();
    }
}`;
    const report = analyzeFtcJavaSource(missingSemi, DEFAULT_ROBOT_HW);
    expect(report.valid).toBe(false);
    const parserErr = report.diagnostics.find((d) => d.source === 'java-parser');
    expect(parserErr).toBeDefined();
    expect(parserErr!.line).toBeGreaterThanOrEqual(9);
  });

  it('flags missing FTC OpMode inheritance and warns about unconfigured HardwareMap devices', () => {
    const badFtc = `
public class PlainClass {
    public void run() {
        Object arm = hardwareMap.get(DcMotorEx.class, "nonExistentClawMotor");
    }
}`;
    const report = analyzeFtcJavaSource(badFtc, DEFAULT_ROBOT_HW);
    expect(report.valid).toBe(false);
    expect(report.diagnostics.some((d) => d.message.includes('extend LinearOpMode or OpMode'))).toBe(true);
    expect(
      report.diagnostics.some(
        (d) => d.source === 'hardwareMap' && d.message.includes('nonExistentClawMotor')
      )
    ).toBe(true);
  });

  it('handles empty source safely', () => {
    const report = analyzeFtcJavaSource('   ');
    expect(report.valid).toBe(false);
    expect(report.diagnostics).toHaveLength(1);
  });

  it('catches real Java type mismatches, duplicate declarations, misspelled FTC SDK methods, and hardware type mismatches', () => {
    const buggy = `package org.firstinspires.ftc.teamcode;
import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.robotcore.hardware.Servo;

@TeleOp(name="BuggyTypes")
public class BuggyTypes extends LinearOpMode {
    @Override
    public void runOpMode() {
        DcMotorEx frontLeft = hardwareMap.get(DcMotorEx.class, "frontLeft");
        Servo wrongKind = hardwareMap.get(Servo.class, "frontLeft");
        int count = "notANumber";
        boolean flag = 42;
        double speed = 0.5;
        double speed = 0.8;
        waitForStart();
        frontLeft.setPowe(speed);
    }
}`;
    const report = analyzeFtcJavaSource(buggy, DEFAULT_ROBOT_HW);
    expect(report.valid).toBe(false);
    const msgs = report.diagnostics.map((d) => d.message);
    expect(msgs.some((m) => m.includes('Incompatible types') && m.includes('count'))).toBe(true);
    expect(msgs.some((m) => m.includes('Incompatible types') && m.includes('flag'))).toBe(true);
    expect(msgs.some((m) => m.includes("Variable 'speed' is already defined"))).toBe(true);
    expect(msgs.some((m) => m.includes("Cannot resolve method 'setPowe()'") && m.includes("setPower"))).toBe(true);
    expect(msgs.some((m) => m.includes('Hardware type mismatch') && m.includes('frontLeft'))).toBe(true);
  });

  it('formats syntax errors cleanly without Chevrotain filler text', () => {
    const broken = `@TeleOp(name="S")
public class S extends LinearOpMode {
    public void runOpMode() {
        double x = 1.0
        waitForStart();
    }
}`;
    const report = analyzeFtcJavaSource(broken, DEFAULT_ROBOT_HW);
    expect(report.valid).toBe(false);
    const err = report.diagnostics.find((d) => d.source === 'java-parser')!;
    expect(err.message).not.toContain('Sad sad panda');
    expect(err.message).toMatch(/Expecting/i);
  });

  it('ignores braces inside Java string and char literals when tracking lexical scopes', () => {
    const withStringBraces = `package org.firstinspires.ftc.teamcode;
import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;

@TeleOp(name="StringBraces")
public class StringBraces extends LinearOpMode {
    @Override
    public void runOpMode() {
        String openBraceStr = "{{{";
        if (true) {
            double x = 1.0;
            telemetry.addData("A", x);
        }
        if (true) {
            double x = 2.0;
            telemetry.addData("B", x);
        }
        telemetry.addData("Raw", openBraceStr);
        telemetry.update();
        waitForStart();
    }
}`;
    const report = analyzeFtcJavaSource(withStringBraces, DEFAULT_ROBOT_HW);
    const errors = report.diagnostics.filter((d) => d.severity === 'error');
    expect(errors, `Unexpected scope errors: ${JSON.stringify(errors)}`).toHaveLength(0);
    expect(report.valid).toBe(true);
  });
});
