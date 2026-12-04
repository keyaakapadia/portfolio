const statusLabel = document.querySelector("#student-status");
const studentMessage = document.querySelector("#student-message");
const deskMessage = document.querySelector("#desk-message");
const packing = document.querySelector("#packing");
const packedCount = document.querySelector("#packed-count");
const packingItems = Array.from(packing.querySelectorAll("input"));
const dropoff = document.querySelector("#dropoff");
const flag = document.querySelector("#flag");
const verify = document.querySelector("#verify");

const stages = {
  loan: ["Checked out", "Due Friday at 3:00 PM · Tool Checkout", "Log the drop-off when the case reaches the desk."],
  pending: ["Awaiting verification", "The desk has received your case and is checking its contents.", "Check all four components before closing this loan."],
  missing: ["Item still due", "Spare battery is missing. Bring it to Tool Checkout to close the loan.", "Verify the complete kit after the spare battery is returned."],
  complete: ["Return complete", "The desk verified all four components. Your loan is closed.", "All components verified. The kit is ready for its next loan."],
};

function render(stage) {
  const [label, studentCopy, deskCopy] = stages[stage];
  statusLabel.textContent = label;
  statusLabel.dataset.state = stage;
  studentMessage.textContent = studentCopy;
  deskMessage.textContent = deskCopy;
  packing.disabled = stage !== "loan";
  dropoff.disabled = stage !== "loan";
  flag.disabled = stage !== "pending";
  verify.disabled = stage !== "pending" && stage !== "missing";
}

function updatePackedCount() {
  const packed = packingItems.filter(item => item.checked).length;
  packedCount.textContent = `${packed} of ${packingItems.length} packed`;
}

packing.addEventListener("change", updatePackedCount);
dropoff.addEventListener("click", () => render("pending"));
flag.addEventListener("click", () => render("missing"));
verify.addEventListener("click", () => render("complete"));
document.querySelector("#reset").addEventListener("click", () => {
  for (const item of packingItems) item.checked = false;
  updatePackedCount();
  render("loan");
});
