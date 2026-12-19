import * as T from "three";
export function lookControls() {
  let drag,
    yaw = 0,
    pitch = 0;
  addEventListener("pointerdown", (e) => {
    if (
      e.button !== 0 ||
      !e.target.closest(".board") ||
      e.target.closest("button")
    )
      return;
    drag = [e.clientX, e.clientY, e.pointerId];
    e.target.setPointerCapture(e.pointerId);
  });
  addEventListener("pointermove", (e) => {
    if (!drag || drag[2] !== e.pointerId) return;
    yaw = T.MathUtils.clamp(
      ((e.clientX - drag[0]) / innerWidth) * 0.64,
      -0.26,
      0.26,
    );
    pitch = T.MathUtils.clamp(
      ((e.clientY - drag[1]) / innerHeight) * 0.53,
      -0.16,
      0.19,
    );
  });
  function release() {
    drag = null;
  }
  for (let event of ["pointerup", "pointercancel", "blur"])
    addEventListener(event, release);
  return (camera) => {
    if (!drag) {
      yaw *= 0.8;
      pitch *= 0.8;
    }
    camera.rotation.order = "YXZ";
    camera.rotation.y += yaw;
    camera.rotation.x += pitch;
    document.body.classList.toggle(
      "looking",
      !!drag && Math.abs(yaw) + Math.abs(pitch) > 0.07,
    );
  };
}
