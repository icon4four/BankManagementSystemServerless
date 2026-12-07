import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("calculateAverageBalance Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let getTableValueStub: sinon.SinonStub;
    let GSItableValuesStub: sinon.SinonStub;
    let calculateAverageBalance: (
        accountId: number,
        startDate: Date,
        endDate: Date
    ) => Promise<number>;

    const startDate = new Date("2026-10-01T00:00:00.000Z");
    const endDate = new Date("2026-10-03T00:00:00.000Z");

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        process.env.ACCOUNTS_TABLE = "accounts";
        process.env.TRANSACTIONS_TABLE = "transactions";

        getTableValueStub = sandbox.stub();
        GSItableValuesStub = sandbox.stub();

        const module = await esmock(
            "../../src/helpers/transactionHelper.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: getTableValueStub,
                    GSItableValues: GSItableValuesStub
                }
            }
        );

        calculateAverageBalance = module.calculateAverageBalance;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should calculate the average daily balance from successful transactions", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 105, account_archived: false }
        });

        GSItableValuesStub.resolves({
            Items: [
                {
                    transactionId: 1,
                    accountId: 1001,
                    transactionName: "CREDIT",
                    amount: 50,
                    status: "SUCCESS",
                    createdAt: "2026-10-01T10:00:00.000Z"
                },
                {
                    transactionId: 2,
                    accountId: 1001,
                    transactionName: "DEBIT",
                    amount: 20,
                    fee: 5,
                    status: "SUCCESS",
                    createdAt: "2026-10-02T10:00:00.000Z"
                }
            ]
        });

        const result = await calculateAverageBalance(1001, startDate, endDate);

        // Day 1 closing: 130; day 2 closing: 105
        expect(result).to.equal(117.5);
        expect(getTableValueStub.calledOnceWithExactly(
            "accounts", "accountId", 1001
        )).to.equal(true);
        expect(GSItableValuesStub.calledOnce).to.equal(true);
    });

    it("should return zero when the current balance is zero and there are no transactions", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 0, account_archived: false }
        });
        GSItableValuesStub.resolves({ Items: [] });

        const result = await calculateAverageBalance(1001, startDate, endDate);

        expect(result).to.equal(0);
    });

    it("should treat a missing transaction fee as zero", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 80, account_archived: false }
        });
        GSItableValuesStub.resolves({
            Items: [{
                transactionId: 1,
                accountId: 1001,
                transactionName: "DEBIT",
                amount: 20,
                status: "SUCCESS",
                createdAt: "2026-10-01T10:00:00.000Z"
            }]
        });

        const result = await calculateAverageBalance(1001, startDate, endDate);

        // Opening balance 100; day 1 closes at 80; day 2 remains 80.
        expect(result).to.equal(80);
    });

    it("should return the average when Items is undefined", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 25, account_archived: false }
        });
        GSItableValuesStub.resolves({});

        const result = await calculateAverageBalance(1001, startDate, endDate);

        expect(result).to.equal(25);
    });

    it("should reject an invalid account id", async function () {
        try {
            await calculateAverageBalance(0, startDate, endDate);
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("Invalid accountId or maintenance date range");
        }
    });

    it("should reject invalid dates", async function () {
        try {
            await calculateAverageBalance(
                1001,
                new Date("invalid"),
                endDate
            );
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("Invalid accountId or maintenance date range");
        }
    });

    it("should reject a range with no complete UTC calendar day", async function () {
        try {
            await calculateAverageBalance(
                1001,
                new Date("2026-10-01T01:00:00.000Z"),
                new Date("2026-10-01T23:00:00.000Z")
            );
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("The maintenance date range must contain at least one UTC calendar day");
        }
    });

    it("should reject an account that is missing or archived", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 25, account_archived: true }
        });

        try {
            await calculateAverageBalance(1001, startDate, endDate);
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("Account 1001 not found or archived");
        }
    });

    it("should reject a negative account balance", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: -1, account_archived: false }
        });

        try {
            await calculateAverageBalance(1001, startDate, endDate);
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("Invalid balance for account 1001");
        }
    });

    it("should reject invalid transaction data", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 25, account_archived: false }
        });
        GSItableValuesStub.resolves({
            Items: [{
                transactionId: 1,
                accountId: 1001,
                transactionName: "OTHER",
                amount: 10,
                status: "SUCCESS",
                createdAt: "2026-10-01T10:00:00.000Z"
            }]
        });

        try {
            await calculateAverageBalance(1001, startDate, endDate);
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message)
                .to.equal("Invalid transaction data: 1");
        }
    });

    it("should propagate a DynamoDB account lookup error", async function () {
        getTableValueStub.rejects(new Error("Account lookup failed"));

        try {
            await calculateAverageBalance(1001, startDate, endDate);
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message).to.equal("Account lookup failed");
        }
    });

    it("should propagate a DynamoDB transaction query error", async function () {
        getTableValueStub.resolves({
            Item: { accountId: 1001, balance: 25, account_archived: false }
        });
        GSItableValuesStub.rejects(new Error("Transaction query failed"));

        try {
            await calculateAverageBalance(1001, startDate, endDate);
            expect.fail("Expected an error");
        } catch (error) {
            expect((error as Error).message).to.equal("Transaction query failed");
        }
    });
});

describe("lastTransactionAmount Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let GSItableValuesStub: sinon.SinonStub;
    let lastTransactionAmount: (accountId: number) => Promise<number>;

    beforeEach(async function () {
        sandbox = sinon.createSandbox();
        process.env.TRANSACTIONS_TABLE = "transactions";
        GSItableValuesStub = sandbox.stub();

        const module = await esmock("../../src/helpers/transactionHelper.js", {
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
            Items: [{ amount: 2000 }, { amount: "1500" }, { amount: 1000 }]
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
        expect(await lastTransactionAmount(1001)).to.equal(0);
    });

    it("should return 0 when Items is undefined", async function () {
        GSItableValuesStub.resolves({});
        expect(await lastTransactionAmount(1001)).to.equal(0);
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

        const module = await esmock("../../src/helpers/transactionHelper.js", {
            "../../src/services/dynamodbService.js": {
                GSItableValues: GSItableValuesStub,
                updateTableValues: updateTableValuesStub
            }
        });

        suspiciousTransaction = module.suspiciousTransaction;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should return false when transaction count is below the suspicious limit", async function () {
        GSItableValuesStub.resolves({
            Items: [{ transactionId: 1 }, { transactionId: 2 }, { transactionId: 3 }, { transactionId: 4 }]
        });

        expect(await suspiciousTransaction(1001)).to.equal(false);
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
                { transactionId: 3 },
                { transactionId: 4 },
                { transactionId: 5 }
            ]
        });
        updateTableValuesStub.resolves({});

        expect(await suspiciousTransaction(1001)).to.equal(true);
        expect(updateTableValuesStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.firstCall.args[0]).to.equal("accounts");
        expect(updateTableValuesStub.firstCall.args[1]).to.deep.equal({ accountId: 1001 });
        expect(updateTableValuesStub.firstCall.args[2]).to.deep.equal({ status: "INACTIVE" });
    });

    it("should return false when Items is undefined", async function () {
        GSItableValuesStub.resolves({});
        expect(await suspiciousTransaction(1001)).to.equal(false);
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
                { transactionId: 3 },
                { transactionId: 4 },
                { transactionId: 5 }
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

describe("Transaction Fee Helper", function () {
    let sandbox: sinon.SinonSandbox;
    let tableValueStub: sinon.SinonStub;
    let transactionHelper: typeof import("../../src/helpers/transactionHelper.js");

    beforeEach(async function () {
        sandbox = sinon.createSandbox();
        process.env.TRANSACTIONS_TABLE = "transactions";
        tableValueStub = sandbox.stub();

        transactionHelper = await esmock("../../src/helpers/transactionHelper.js", {
            "../../src/services/dynamodbService.js": {
                tableValue: tableValueStub
            }
        });
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should return the configured deposit fee", function () {
        expect(transactionHelper.getDepositFee()).to.equal(0);
    });

    it("should return the configured transfer fee", function () {
        expect(transactionHelper.getTransactionFee()).to.equal(5);
    });

    it("should return 0 when successful withdrawals are below the free limit", async function () {
        tableValueStub.resolves({
            Items: [{ transactionId: 1 }, { transactionId: 2 }]
        });

        expect(await transactionHelper.getWithdrawTransferFee(1001)).to.equal(0);
        expect(tableValueStub.calledOnce).to.equal(true);
    });

    it("should return the withdrawal fee when the free limit has been reached", async function () {
        tableValueStub.resolves({
            Items: [{ transactionId: 1 }, { transactionId: 2 }, { transactionId: 3 }]
        });

        expect(await transactionHelper.getWithdrawTransferFee(1001)).to.equal(20);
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

        expect(await transactionHelper.getWithdrawTransferFee(1001)).to.equal(20);
    });

    it("should treat missing Items as an empty list and return 0", async function () {
        tableValueStub.resolves({});
        expect(await transactionHelper.getWithdrawTransferFee(1001)).to.equal(0);
    });

    it("should propagate an error from tableValue", async function () {
        tableValueStub.rejects(new Error("DynamoDB error"));

        try {
            await transactionHelper.getWithdrawTransferFee(1001);
            expect.fail("Expected getWithdrawTransferFee to reject");
        } catch (error) {
            expect((error as Error).message).to.equal("DynamoDB error");
        }
    });
});
