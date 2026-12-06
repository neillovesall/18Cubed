import type { OpModeFile } from '../types/java';

export const SAMPLE_OPMODES: OpModeFile[] = [
  {
    id: 'teleop_field_centric',
    name: 'TeleOpFieldCentric.java',
    type: 'TeleOp',
    code: `package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;
import com.qualcomm.robotcore.hardware.DcMotor;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.robotcore.hardware.IMU;
import com.qualcomm.hardware.lynx.LynxModule;
import com.qualcomm.hardware.limelightvision.Limelight3A;
import com.qualcomm.hardware.limelightvision.LLResult;
import com.qualcomm.robotcore.util.ElapsedTime;

@TeleOp(name = "BIOBUZZ Field-Centric TeleOp", group = "18Cubed")
public class TeleOpFieldCentric extends LinearOpMode {

    @Override
    public void runOpMode() {
        DcMotorEx frontLeft  = hardwareMap.get(DcMotorEx.class, "frontLeft");
        DcMotorEx frontRight = hardwareMap.get(DcMotorEx.class, "frontRight");
        DcMotorEx backLeft   = hardwareMap.get(DcMotorEx.class, "backLeft");
        DcMotorEx backRight  = hardwareMap.get(DcMotorEx.class, "backRight");
        DcMotorEx flywheel   = hardwareMap.get(DcMotorEx.class, "flywheel");
        DcMotorEx turret     = hardwareMap.get(DcMotorEx.class, "turret");
        DcMotorEx intake     = hardwareMap.get(DcMotorEx.class, "intake");
        Limelight3A limelight = hardwareMap.get(Limelight3A.class, "limelight");
        IMU imu = hardwareMap.get(IMU.class, "imu");

        frontLeft.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);
        frontRight.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);
        backLeft.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);
        backRight.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);

        flywheel.setMode(DcMotor.RunMode.RUN_USING_ENCODER);
        flywheel.setVelocityPIDFCoefficients(12.0, 0.0, 1.2, 13.5);

        telemetry.addData("Status", "Initialized - BIOBUZZ Ready");
        telemetry.update();

        waitForStart();
        ElapsedTime runtime = new ElapsedTime();

        while (opModeIsActive()) {
            double y = -gamepad1.left_stick_y;
            double x = gamepad1.left_stick_x * 1.1;
            double rx = gamepad1.right_stick_x;

            double botHeading = imu.getRobotYawPitchRollAngles().getYaw();
            double rotX = x * Math.cos(-botHeading) - y * Math.sin(-botHeading);
            double rotY = x * Math.sin(-botHeading) + y * Math.cos(-botHeading);

            double denominator = Math.max(Math.abs(rotY) + Math.abs(rotX) + Math.abs(rx), 1.0);
            frontLeft.setPower((rotY + rotX + rx) / denominator);
            backLeft.setPower((rotY - rotX + rx) / denominator);
            frontRight.setPower((rotY - rotX - rx) / denominator);
            backRight.setPower((rotY + rotX - rx) / denominator);

            // Auto-aim turret with Limelight 3A AprilTag tx (+tx = target to camera right => +turretPower rotates CW right)
            LLResult result = limelight.getLatestResult();
            if (result != null && result.isValid()) {
                double turretCmd = result.getTx() * 0.032;
                turret.setPower(Math.max(-0.65, Math.min(0.65, turretCmd)));
            } else {
                turret.setPower(gamepad2.right_stick_x * 0.5);
            }

            // Intake & Flywheel
            intake.setPower(gamepad1.left_bumper ? 1.0 : 0.0);
            if (gamepad1.right_trigger > 0.25 || gamepad1.a) {
                flywheel.setVelocity(2100.0);
            } else {
                flywheel.setVelocity(0.0);
            }

            telemetry.addData("Runtime", runtime.seconds());
            telemetry.addData("Flywheel Vel (tps)", flywheel.getVelocity());
            telemetry.addData("LL Tag", result != null && result.isValid() ? result.getFiducialId() : -1);
            telemetry.update();
            idle();
        }
    }
}
`,
  },
  {
    id: 'auto_biobuzz_pedro',
    name: 'AutoBiobuzzPedro.java',
    type: 'Autonomous',
    code: `package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.eventloop.opmode.Autonomous;
import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.hardware.limelightvision.Limelight3A;
import com.qualcomm.hardware.limelightvision.LLResult;
import com.pedropathing.follower.Follower;
import com.pedropathing.localization.Pose;
import com.pedropathing.pathgen.BezierCurve;
import com.pedropathing.pathgen.Point;

@Autonomous(name = "BIOBUZZ Auto - Pedro 3.0 + Turret", group = "18Cubed")
public class AutoBiobuzzPedro extends LinearOpMode {

    @Override
    public void runOpMode() {
        DcMotorEx flywheel = hardwareMap.get(DcMotorEx.class, "flywheel");
        DcMotorEx intake   = hardwareMap.get(DcMotorEx.class, "intake");
        DcMotorEx turret   = hardwareMap.get(DcMotorEx.class, "turret");
        Limelight3A ll     = hardwareMap.get(Limelight3A.class, "limelight");
        Follower follower  = new Follower(hardwareMap);

        follower.setStartingPose(new Pose(24.0, 28.0, Math.PI));
        telemetry.addData("Auto", "Ready on Red Start Tile");
        telemetry.update();

        waitForStart();

        // Phase 1: Spin up flywheel and follow curved spline to Pollen cluster
        flywheel.setVelocity(2050.0);
        intake.setPower(1.0);
        follower.followPath(
            new BezierCurve(
                new Point(24.0, 28.0),
                new Point(48.0, 56.0),
                new Point(64.0, 96.0)
            )
        );

        while (opModeIsActive() && follower.isBusy()) {
            follower.update();
            LLResult res = ll.getLatestResult();
            if (res != null && res.isValid()) {
                turret.setPower(Math.max(-0.5, Math.min(0.5, res.getTx() * 0.03)));
            }
            telemetry.addData("Pose X (in)", follower.getPose().getX());
            telemetry.addData("Pose Y (in)", follower.getPose().getY());
            telemetry.addData("Flywheel", flywheel.getVelocity());
            telemetry.update();
            sleep(20);
        }

        // Phase 2: Aim & fire burst into BIOBUZZ Flower
        intake.setPower(0.0);
        flywheel.setVelocity(2200.0);
        sleep(900);

        telemetry.addData("Auto", "Sequence Complete");
        telemetry.update();
    }
}
`,
  },
  {
    id: 'turret_limelight_aim',
    name: 'TurretLimelightAutoAim.java',
    type: 'Autonomous',
    code: `package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.eventloop.opmode.TeleOp;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.hardware.limelightvision.Limelight3A;
import com.qualcomm.hardware.limelightvision.LLResult;
import com.qualcomm.robotcore.util.ElapsedTime;

@TeleOp(name = "Turret AprilTag PID Lock", group = "18Cubed")
public class TurretLimelightAutoAim extends LinearOpMode {

    @Override
    public void runOpMode() {
        DcMotorEx turret   = hardwareMap.get(DcMotorEx.class, "turret");
        DcMotorEx flywheel = hardwareMap.get(DcMotorEx.class, "flywheel");
        Limelight3A ll     = hardwareMap.get(Limelight3A.class, "limelight");

        double kP = 0.032;
        double kD = 0.004;
        double lastErr = 0.0;

        waitForStart();
        ElapsedTime timer = new ElapsedTime();
        flywheel.setVelocity(1950.0);

        while (opModeIsActive()) {
            double dt = Math.max(0.005, timer.seconds());
            timer.reset();

            LLResult res = ll.getLatestResult();
            if (res != null && res.isValid()) {
                // +tx means AprilTag is to camera right -> positive turret power turns CW right to center tx -> 0
                double err = res.getTx();
                double deriv = (err - lastErr) / dt;
                double out = kP * err + kD * deriv;
                turret.setPower(Math.max(-0.7, Math.min(0.7, out)));
                lastErr = err;
                telemetry.addData("Locked Tag", res.getFiducialId());
                telemetry.addData("tx (deg)", res.getTx());
                telemetry.addData("Turret Out", out);
            } else {
                // Sweep slowly to acquire AprilTag
                turret.setPower(0.28);
                telemetry.addData("Locked Tag", "Scanning...");
            }
            telemetry.update();
            sleep(16);
        }
    }
}
`,
  },
];
