import { runAccountMaintenance } from "../../jobs/accountMaintenanceJob.js";

export const handler = async (): Promise<void> => {
    console.log("Scheduled account maintenance Lambda started.");

    try {
        await runAccountMaintenance();
        console.log("Scheduled account maintenance Lambda completed.");
    } catch (error) {
        console.error("Scheduled account maintenance Lambda failed:", error);

        // Re-throw so AWS records the invocation as failed
        // and can retry according to the configured retry policy.
        throw error;
    }
};