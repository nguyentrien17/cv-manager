import { authStore } from "./store/auth";
import { backupStore } from "./store/backup";
import { connect } from "./store/connection";
import { cvStore } from "./store/cvs";
import { profileStore } from "./store/profile";
import type { OpenStore } from "./types";

export const openStore: OpenStore = async (options) => {
  const connection = await connect(options);
  return {
    ...cvStore(connection),
    ...profileStore(connection),
    ...backupStore(connection),
    ...authStore(connection),
    close: connection.close,
  };
};
