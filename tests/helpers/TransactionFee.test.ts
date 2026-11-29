import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("Transaction Fee Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let tableValueStub: sinon.SinonStub;
    let transactionFee: typeof import("../../src/helpers/TransactionFee.js");

    const transactionConfig = {
        DEPOSIT_FEE: 0,
        TRANSFER_FEE: 5,
        WITHDRAWAL_FREE_LIMIT: 3,
        WITHDRAWAL_FEE: 20
    };

    beforeEach(async function () {
        sandbox = sinon.createSandbox();
        process.env.TRANSACTIONS_TABLE = "transactions";

        tableValueStub = sandbox.stub();

        transactionFee = await esmock("../../src/helpers/TransactionFee.js", {
            "../../src/services/dynamodbService.js": {
                tableValue: tableValueStub
            },
            "../../src/utils/transactionConfigUtil.js": {
                TRANSACTION_CONFIG: transactionConfig
            }
        });
    });

    afterEach(function () {
        sandbox.restore();
    });

    describe("getDepositFee", function () {
        it("should return the configured deposit fee", function () {
            expect(transactionFee.getDepositFee()).to.equal(0);
        });
    });

    describe("getTransactionFee", function () {
        it("should return the configured transfer fee", function () {
            expect(transactionFee.getTransactionFee()).to.equal(5);
        });
    });

    describe("getWithdrawTransferFee", function () {
        it("should return 0 when successful withdrawals are below the free limit", async function () {
            tableValueStub.resolves({ Items: [{ transactionId: 1 }, { transactionId: 2 }] });

            const fee = await transactionFee.getWithdrawTransferFee(1001);

            expect(fee).to.equal(0);
            expect(tableValueStub.calledOnce).to.equal(true);
        });

        it("should return the withdrawal fee when the free limit has been reached", async function () {
            tableValueStub.resolves({
                Items: [
                    { transactionId: 1 },
                    { transactionId: 2 },
                    { transactionId: 3 }
                ]
            });

            const fee = await transactionFee.getWithdrawTransferFee(1001);

            expect(fee).to.equal(20);
        });

        it("should return the withdrawal fee when successful withdrawals exceed the free limit", async function () {
            tableValueStub.resolves({
                Items: [
                    { transactionId: 1 },
                    { transactionId: 2 },
                    { transactionId: 3 },
                    { transactionId: 4 }
                ]
            });

            const fee = await transactionFee.getWithdrawTransferFee(1001);

            expect(fee).to.equal(20);
        });

        it("should treat missing Items as an empty list and return 0", async function () {
            tableValueStub.resolves({});

            const fee = await transactionFee.getWithdrawTransferFee(1001);

            expect(fee).to.equal(0);
        });

        it("should propagate an error from tableValue", async function () {
            tableValueStub.rejects(new Error("DynamoDB error"));

            try {
                await transactionFee.getWithdrawTransferFee(1001);
                expect.fail("Expected getWithdrawTransferFee to reject");
            } catch (error) {
                expect((error as Error).message).to.equal("DynamoDB error");
            }
        });
    });
});