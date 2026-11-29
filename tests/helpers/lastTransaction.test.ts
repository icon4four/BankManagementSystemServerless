import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("lastTransactionAmount Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let GSItableValuesStub: sinon.SinonStub;
    let lastTransactionAmount: (accountId: number) => Promise<number>;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        process.env.TRANSACTIONS_TABLE = "transactions";

        GSItableValuesStub = sandbox.stub();

        const module = await esmock("../../src/helpers/lastTransaction.js", {
            "../../src/services/dynamodbService.js": {
                GSItableValues: GSItableValuesStub
            }
        });

        lastTransactionAmount = module.lastTransactionAmount;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should return the total amount of successful withdrawals and transfers", async function () {
        GSItableValuesStub.resolves({
            Items: [
                { amount: 2000 },
                { amount: "1500" },
                { amount: 1000 }
            ]
        });

        const result = await lastTransactionAmount(1001);

        expect(result).to.equal(4500);
        expect(GSItableValuesStub.calledOnce).to.equal(true);
        expect(GSItableValuesStub.firstCall.args[0]).to.equal("transactions");
        expect(GSItableValuesStub.firstCall.args[1]).to.equal("AccountIdIndex");
        expect(GSItableValuesStub.firstCall.args[2]).to.equal("accountId");
        expect(GSItableValuesStub.firstCall.args[3]).to.equal(1001);
    });

    it("should return 0 when no transactions are found", async function () {
        GSItableValuesStub.resolves({ Items: [] });

        const result = await lastTransactionAmount(1001);

        expect(result).to.equal(0);
    });

    it("should return 0 when Items is undefined", async function () {
        GSItableValuesStub.resolves({});

        const result = await lastTransactionAmount(1001);

        expect(result).to.equal(0);
    });

    it("should propagate an error when the DynamoDB query fails", async function () {
        GSItableValuesStub.rejects(new Error("DynamoDB query failed"));

        try {
            await lastTransactionAmount(1001);
            expect.fail("Expected the helper to throw an error");
        } catch (error) {
            expect((error as Error).message).to.equal("DynamoDB query failed");
        }
    });
});