"use client";

const HOME_OPEN_BOARD_PICKER_EVENT = "obsiflow:command-home-open-board-picker";
const HOME_OPEN_WORKSPACE_EVENT = "obsiflow:command-home-open-new-workspace";

function dispatchHomeDialogEvent(eventName: string) {
  if (typeof window === "undefined") {
    console.warn("[CommandCenter] Unable to dispatch home dialog event on the server.", {
      eventName,
    });
    return;
  }

  window.dispatchEvent(new CustomEvent(eventName));
}

function openBoardPickerDialog() {
  dispatchHomeDialogEvent(HOME_OPEN_BOARD_PICKER_EVENT);
}

function openNewWorkspaceDialog() {
  dispatchHomeDialogEvent(HOME_OPEN_WORKSPACE_EVENT);
}

export {
  HOME_OPEN_BOARD_PICKER_EVENT,
  HOME_OPEN_WORKSPACE_EVENT,
  openBoardPickerDialog,
  openNewWorkspaceDialog,
};
