import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("Transfer Amount", function () {
    let sandbox: sinon.SinonSandbox;
    let getTableValueStub: sinon.SinonStub;
    let getTransactionFeeStub: sinon.SinonStub;
    let updateTableValuesStub: sinon.SinonStub;
    let PutOperationStub: sinon.SinonStub;
    let transferAmount: (
        input: any,
        account: any,
        accountTable: string,
        transaction: any,
        transactionTable: string
    ) => Promise<any>;

    const account = {
        Item: {
            accountId: 1001,
            balance: 20000,
            status: "ACTIVE",
            account_archived: false,
        },
    };

    const destinationAccount = {
        Item: {
            accountId: 1002,
            balance: 5000,
            status: "ACTIVE",
            account_archived: false,
        },
    };

    const input = { toAccountID: 1002 };

    const transaction = {
        transactionId: 100000001,
        customerId: 101,
        accountId: 1001,
        amount: 1000,
        transactionType: "TRANSFER",
        transactionName: "DEBIT",
    };

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        getTableValueStub = sandbox.stub().resolves(destinationAccount);
        getTransactionFeeStub = sandbox.stub().resolves(5);
        updateTableValuesStub = sandbox.stub().resolves({});
        PutOperationStub = sandbox.stub().resolves({});

        const module = await esmock(
            "../../src/lambda/transactions/TransferAmount.js",
            {
                "../../src/services/dynamodbService.js": {
                    getTableValue: getTableValueStub,
                    updateTableValues: updateTableValuesStub,
                    PutOperation: PutOperationStub,
                },
                "../../src/helpers/transactionHelper.js": {
                    getTransactionFee: getTransactionFeeStub,
                },
            },
        );

        transferAmount = module.transferAmount;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should update both account balances and record a successful transfer", async function () {
        const result = await transferAmount(
            input,
            account,
            "accounts",
            transaction,
            "transactions",
        );

        expect(result.statusCode).to.equal(201);
        expect(JSON.parse(result.body).data.status).to.equal("SUCCESS");

        expect(updateTableValuesStub.callCount).to.equal(2);
        expect(updateTableValuesStub.firstCall.args).to.deep.equal([
            "accounts",
            { accountId: 1001 },
            { balance: 18995 },
        ]);
        expect(updateTableValuesStub.secondCall.args).to.deep.equal([
            "accounts",
            { accountId: 1002 },
            { balance: 6000 },
        ]);

        expect(PutOperationStub.calledOnce).to.equal(true);
        expect(PutOperationStub.firstCall.args).to.deep.equal([
            "transactions",
            { ...transaction, status: "SUCCESS", fee: 5 },
            "transactionId",
        ]);
    });

    it("should record a failed transfer when the destination account is missing", async function () {
        getTableValueStub.resolves({});

        const result = await transferAmount(
            input,
            account,
            "accounts",
            transaction,
            "transactions",
        );

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).data.status).to.equal("FAILED");
        expect(updateTableValuesStub.called).to.equal(false);
        expect(PutOperationStub.calledOnce).to.equal(true);
    });

    it("should reject a destination account that is not active", async function () {
        getTableValueStub.resolves({
            Item: { ...destinationAccount.Item, status: "INACTIVE" },
        });

        const result = await transferAmount(
            input,
            account,
            "accounts",
            transaction,
            "transactions",
        );

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).data.status).to.equal("FAILED");
        expect(updateTableValuesStub.called).to.equal(false);
        expect(PutOperationStub.calledOnce).to.equal(true);
    });

    it("should reject an archived destination account", async function () {
        getTableValueStub.resolves({
            Item: { ...destinationAccount.Item, account_archived: true },
        });

        const result = await transferAmount(
            input,
            account,
            "accounts",
            transaction,
            "transactions",
        );

        expect(result.statusCode).to.equal(404);
        expect(JSON.parse(result.body).data.status).to.equal("FAILED");
        expect(updateTableValuesStub.called).to.equal(false);
    });

    it("should reject a transfer to the source account", async function () {
        getTableValueStub.resolves({
            Item: { ...destinationAccount.Item, accountId: 1001 },
        });

        const result = await transferAmount(
            input,
            account,
            "accounts",
            transaction,
            "transactions",
        );

        expect(result.statusCode).to.equal(409);
        expect(JSON.parse(result.body).data.status).to.equal("FAILED");
        expect(updateTableValuesStub.called).to.equal(false);
    });
});