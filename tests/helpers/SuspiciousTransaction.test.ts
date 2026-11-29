import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("suspiciousTransaction Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let GSItableValuesStub: sinon.SinonStub;
    let updateTableValuesStub: sinon.SinonStub;
    let suspiciousTransaction: (accountId: number) => Promise<boolean>;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        process.env.TRANSACTIONS_TABLE = "transactions";
        process.env.ACCOUNTS_TABLE = "accounts";

        GSItableValuesStub = sandbox.stub();
        updateTableValuesStub = sandbox.stub();

        const module = await esmock("../../src/helpers/SuspiciousTransaction.js", {
            "../../src/services/dynamodbService.js": {
                GSItableValues: GSItableValuesStub,
                updateTableValues: updateTableValuesStub
            },
            "../../src/utils/transactionConfigUtil.js": {
                TRANSACTION_CONFIG: {
                    SUSPICIOUS_TRANSACTION_WINDOW_MINUTES: 10,
                    SUSPICIOUS_TRANSACTION_LIMIT: 3
                }
            }
        });

        suspiciousTransaction = module.suspiciousTransaction;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should return false when transaction count is below the suspicious limit", async function () {
        GSItableValuesStub.resolves({
            Items: [{ transactionId: 1 }, { transactionId: 2 }]
        });

        const result = await suspiciousTransaction(1001);

        expect(result).to.equal(false);
        expect(GSItableValuesStub.calledOnce).to.equal(true);
        expect(GSItableValuesStub.firstCall.args[0]).to.equal("transactions");
        expect(GSItableValuesStub.firstCall.args[1]).to.equal("AccountIdIndex");
        expect(GSItableValuesStub.firstCall.args[2]).to.equal("accountId");
        expect(GSItableValuesStub.firstCall.args[3]).to.equal(1001);
        expect(updateTableValuesStub.called).to.equal(false);
    });

    it("should deactivate the account and return true when transaction count reaches the limit", async function () {
        GSItableValuesStub.resolves({
            Items: [
                { transactionId: 1 },
                { transactionId: 2 },
                { transactionId: 3 }
            ]
        });
        updateTableValuesStub.resolves({});

        const result = await suspiciousTransaction(1001);

        expect(result).to.equal(true);
        expect(updateTableValuesStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.firstCall.args[0]).to.equal("accounts");
        expect(updateTableValuesStub.firstCall.args[1]).to.deep.equal({ accountId: 1001 });
        expect(updateTableValuesStub.firstCall.args[2]).to.deep.equal({ status: "INACTIVE" });
    });

    it("should return false when Items is undefined", async function () {
        GSItableValuesStub.resolves({});

        const result = await suspiciousTransaction(1001);

        expect(result).to.equal(false);
        expect(updateTableValuesStub.called).to.equal(false);
    });

    it("should propagate an error when the DynamoDB query fails", async function () {
        GSItableValuesStub.rejects(new Error("DynamoDB query failed"));

        try {
            await suspiciousTransaction(1001);
            expect.fail("Expected the helper to throw an error");
        } catch (error) {
            expect((error as Error).message).to.equal("DynamoDB query failed");
        }

        expect(updateTableValuesStub.called).to.equal(false);
    });

    it("should propagate an error when account deactivation fails", async function () {
        GSItableValuesStub.resolves({
            Items: [
                { transactionId: 1 },
                { transactionId: 2 },
                { transactionId: 3 }
            ]
        });
        updateTableValuesStub.rejects(new Error("Account update failed"));

        try {
            await suspiciousTransaction(1001);
            expect.fail("Expected the helper to throw an error");
        } catch (error) {
            expect((error as Error).message).to.equal("Account update failed");
        }
    });
});