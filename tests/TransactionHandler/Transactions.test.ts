
import { validation } from "../../src/validations/transactionValidation.js";
import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

process.env.TRANSACTIONS_TABLE = "transactions";
process.env.ACCOUNTS_TABLE = "accounts";

describe("Transactions Lambda", function () {
    let sandbox: sinon.SinonSandbox;

    let IdListStub: sinon.SinonStub;
    let IdsStub: sinon.SinonStub;
    let getTableValueStub: sinon.SinonStub;
    let PutOperationStub: sinon.SinonStub;
    let transferAmountStub: sinon.SinonStub;
    let depositAmountStub: sinon.SinonStub;
    let withdrawAmountStub: sinon.SinonStub;
    let suspiciousTransactionStub: sinon.SinonStub;
    let lastTransactionAmountStub: sinon.SinonStub;

    let handler: (event: any) => Promise<any>;

    const account = {
        accountId: 1001,
        balance: 20000,
    };

    const input = {
        customerId: 101,
        accountId: 1001,
        transactionType: "DEPOSIT",
        transactionName: "CREDIT",
        amount: 1000,
    };

    const event = (body: unknown) => ({
        body: JSON.stringify(body),
    });

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        IdListStub = sandbox.stub().resolves({ Items: [] });
        IdsStub = sandbox.stub().returns(100000000);

        getTableValueStub = sandbox.stub().resolves({
            Item: { ...account },
        });

        PutOperationStub = sandbox.stub().resolves({});

        transferAmountStub = sandbox.stub().resolves({
            statusCode: 200,
            body: JSON.stringify({ success: true }),
        });

        depositAmountStub = sandbox.stub().resolves({
            statusCode: 200,
            body: JSON.stringify({ success: true }),
        });

        withdrawAmountStub = sandbox.stub().resolves({
            statusCode: 200,
            body: JSON.stringify({ success: true }),
        });

        suspiciousTransactionStub = sandbox.stub().resolves(false);
        lastTransactionAmountStub = sandbox.stub().resolves(0);

        const module = await esmock(
            "../../src/lambda/transactions/Transactions.js",
            {
                "../../src/services/dynamodbService.js": {
                    IdList: IdListStub,
                    Ids: IdsStub,
                    getTableValue: getTableValueStub,
                    PutOperation: PutOperationStub,
                },
                "../../src/utils/utils.js": {
                    Ids: IdsStub,
                },
                "../../src/lambda/transactions/TransferAmount.js": {
                    transferAmount: transferAmountStub,
                },
                "../../src/lambda/transactions/DepositAmount.js": {
                    depositAmount: depositAmountStub,
                },
                "../../src/lambda/transactions/WithdrawAmount.js": {
                    withdrawAmount: withdrawAmountStub,
                },
                "../../src/helpers/transactionHelper.js": {
                    suspiciousTransaction: suspiciousTransactionStub,
                    lastTransactionAmount: lastTransactionAmountStub,
                },
                "../../src/validations/transactionValidation.js": {
                    validation,
                },
            },
        );

        handler = module.handler;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should return the validation error when input is invalid", async function () {
        const result = await handler(event({}));

        expect(result.statusCode).to.equal(400);

        const body = JSON.parse(result.body);

        expect(body.success).to.equal(false);
        expect(body.message).to.equal(
            "transaction failed. Account ID is required",
        );

        expect(IdListStub.called).to.equal(false);
        expect(getTableValueStub.called).to.equal(false);
    });

    it("should return 404 when the account does not exist", async function () {
        getTableValueStub.resolves({});

        const result = await handler(event(input));

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).message).to.equal("Account not found");
    });

    it("should process a deposit", async function () {
        const result = await handler(event(input));

        expect(result.statusCode).to.equal(200);
        expect(depositAmountStub.calledOnce).to.equal(true);

        expect(depositAmountStub.firstCall.args[0]).to.deep.equal({
            Item: { ...account },
        });

        expect(depositAmountStub.firstCall.args[2]).to.equal("accounts");
        expect(depositAmountStub.firstCall.args[3]).to.equal("transactions");
    });

    it("should decline a withdrawal when suspicious activity is detected", async function () {
        suspiciousTransactionStub.resolves(true);

        const result = await handler(event({
            ...input,
            transactionType: "WITHDRAW",
            transactionName: "DEBIT",
        }));

        expect(result.statusCode).to.equal(422);
        expect(JSON.parse(result.body).message).to.contain(
            "suspicious transaction activity",
        );
        expect(withdrawAmountStub.called).to.equal(false);
    });

    it("should record a failed withdrawal when the balance is insufficient", async function () {
        const result = await handler(event({
            ...input,
            amount: 25000,
            transactionType: "WITHDRAW",
            transactionName: "DEBIT",
        }));

        expect(result.statusCode).to.equal(422);
        expect(JSON.parse(result.body).data.status).to.equal("FAILED");
        expect(PutOperationStub.calledOnce).to.equal(true);
        expect(withdrawAmountStub.called).to.equal(false);
    });

    it("should process a withdrawal when it passes the checks", async function () {
        const result = await handler(event({
            ...input,
            transactionType: "WITHDRAW",
            transactionName: "DEBIT",
        }));

        expect(result.statusCode).to.equal(200);
        expect(withdrawAmountStub.calledOnce).to.equal(true);
    });

    it("should decline a transfer when the daily transaction limit is exceeded", async function () {
        lastTransactionAmountStub.resolves(9500);

        const result = await handler(event({
            ...input,
            amount: 1000,
            transactionType: "TRANSFER",
            transactionName: "DEBIT",
            toAccountID: 1002,
        }));

        expect(result.statusCode).to.equal(422);
        expect(JSON.parse(result.body).message).to.contain(
            "daily transaction limit",
        );
        expect(transferAmountStub.called).to.equal(false);
    });

    it("should decline a transfer when suspicious activity is detected", async function () {
        suspiciousTransactionStub.resolves(true);

        const result = await handler(event({
            ...input,
            transactionType: "TRANSFER",
            transactionName: "DEBIT",
            toAccountID: 1002,
        }));

        expect(result.statusCode).to.equal(422);
        expect(JSON.parse(result.body).message).to.contain(
            "suspicious transaction activity",
        );
        expect(transferAmountStub.called).to.equal(false);
    });

    it("should record a failed transfer when the balance is insufficient", async function () {
        getTableValueStub.resolves({
            Item: {
                accountId: 1001,
                balance: 500,
            },
        });

        const result = await handler(event({
            ...input,
            amount: 1000,
            transactionType: "TRANSFER",
            transactionName: "DEBIT",
            toAccountID: 1002,
        }));

        expect(result.statusCode).to.equal(422);
        expect(JSON.parse(result.body).data.status).to.equal("FAILED");
        expect(PutOperationStub.calledOnce).to.equal(true);
        expect(transferAmountStub.called).to.equal(false);
    });

    it("should process a transfer when it passes the checks", async function () {
        const transferInput = {
            ...input,
            transactionType: "TRANSFER",
            transactionName: "DEBIT",
            toAccountID: 1002,
        };

        const result = await handler(event(transferInput));

        expect(result.statusCode).to.equal(200);
        expect(transferAmountStub.calledOnce).to.equal(true);
        expect(transferAmountStub.firstCall.args[0]).to.deep.equal(
            transferInput,
        );
    });

    it("should return 422 for an unsupported transaction type", async function () {
        const result = await handler(event({
            ...input,
            transactionType: "OTHER",
        }));

        expect(result.statusCode).to.equal(422);
        expect(JSON.parse(result.body).message).to.contain(
            "DEPOSIT, WITHDRAW, or TRANSFER",
        );
    });

    it("should return 500 when an unexpected error occurs", async function () {
        getTableValueStub.rejects(new Error("Database error"));

        const result = await handler(event(input));

        expect(result.statusCode).to.equal(500);
        expect(JSON.parse(result.body).message).to.equal("Database error");
    });
});
