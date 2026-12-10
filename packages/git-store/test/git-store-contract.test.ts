import type { MessageStore } from "@agent-messaging-tool/core";
import { describeMessageStoreContract } from "../../core/test/contract/message-store-contract.js";
import { createGitStore } from "../src/create-git-store.js";
import { makeCopy, makeStore } from "./support/stores.js";

describeMessageStoreContract("the git store", async (addressBook) => {
  const store = await makeStore(addressBook);
  return { session: async (): Promise<MessageStore> => createGitStore(await makeCopy(store)) };
});
