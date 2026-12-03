import type { PathWaypoint } from '../../types/pathing';

function fmt(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1);
}

/**
 * Generates clean Pedro Pathing 3.0 Java autonomous code directly from the
 * interactive 3D field Bezier waypoints.
 */
export function generatePedroJavaCode(
  waypoints: PathWaypoint[],
  className = 'GeneratedBiobuzzAuto'
): string {
  if (waypoints.length < 2) {
    return `// Add at least 2 waypoints on the BIOBUZZ field to generate a Pedro Pathing trajectory.`;
  }

  const start = waypoints[0];
  const startHeadingRad = ((start.headingDeg * Math.PI) / 180).toFixed(3);

  const segmentBlocks: string[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const c1x = a.xIn + a.ctrlOutX;
    const c1y = a.yIn + a.ctrlOutY;
    const c2x = b.xIn + b.ctrlInX;
    const c2y = b.yIn + b.ctrlInY;

    const actionLines: string[] = [];
    if (b.actionTag === 'intake_on') {
      actionLines.push('        intake.setPower(1.0);');
    } else if (b.actionTag === 'intake_off') {
      actionLines.push('        intake.setPower(0.0);');
    } else if (b.actionTag === 'shoot_burst') {
      actionLines.push('        flywheel.setVelocity(2150.0);');
      actionLines.push('        sleep(650);');
    } else if (b.actionTag === 'tip_hive') {
      actionLines.push('        slides.setPower(0.65);');
      actionLines.push('        sleep(400);');
      actionLines.push('        slides.setPower(0.0);');
    }

    segmentBlocks.push(`        // Segment ${i + 1}: ${a.label} -> ${b.label} (${b.headingMode} heading)
        follower.followPath(
            new BezierCurve(
                new Point(${fmt(a.xIn)}, ${fmt(a.yIn)}),
                new Point(${fmt(c1x)}, ${fmt(c1y)}),
                new Point(${fmt(c2x)}, ${fmt(c2y)}),
                new Point(${fmt(b.xIn)}, ${fmt(b.yIn)})
            )
        );
        while (opModeIsActive() && follower.isBusy()) {
            follower.update();
            telemetry.addData("Segment", "${i + 1}: ${b.label}");
            telemetry.addData("Pose X (in)", follower.getPose().getX());
            telemetry.addData("Pose Y (in)", follower.getPose().getY());
            telemetry.update();
            sleep(16);
        }${actionLines.length > 0 ? '\n' + actionLines.join('\n') : ''}`);
  }

  return `package org.firstinspires.ftc.teamcode;

import com.qualcomm.robotcore.eventloop.opmode.Autonomous;
import com.qualcomm.robotcore.eventloop.opmode.LinearOpMode;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.pedropathing.follower.Follower;
import com.pedropathing.localization.Pose;
import com.pedropathing.pathgen.BezierCurve;
import com.pedropathing.pathgen.Point;

@Autonomous(name = "BIOBUZZ Pedro Auto (${waypoints.length} WP)", group = "18Cubed")
public class ${className} extends LinearOpMode {

    @Override
    public void runOpMode() {
        DcMotorEx flywheel = hardwareMap.get(DcMotorEx.class, "flywheel");
        DcMotorEx intake   = hardwareMap.get(DcMotorEx.class, "intake");
        DcMotorEx slides   = hardwareMap.get(DcMotorEx.class, "slides");
        Follower follower  = new Follower(hardwareMap);

        follower.setStartingPose(new Pose(${fmt(start.xIn)}, ${fmt(start.yIn)}, ${startHeadingRad}));
        telemetry.addData("Pedro Path", "${waypoints.length} waypoints loaded");
        telemetry.update();

        waitForStart();

${segmentBlocks.join('\n\n')}

        flywheel.setVelocity(0.0);
        intake.setPower(0.0);
        telemetry.addData("Status", "Autonomous Path Complete");
        telemetry.update();
    }
}
`;
}
