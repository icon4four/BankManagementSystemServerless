import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("Withdraw Amount", function () {
    let sandbox: sinon.SinonSandbox;
    let getWithdrawTransferFeeStub: sinon.SinonStub;
    let updateTableValuesStub: sinon.SinonStub;
    let PutOperationStub: sinon.SinonStub;
    let withdrawAmount: (
        account: any,
        transaction: any,
        accountTable: string,
        transactionTable: string
    ) => Promise<any>;

    const account = {
        Item: {
            accountId: 1001,
            balance: 20000,
        },
    };

    const transaction = {
        transactionId: 100000001,
        customerId: 101,
        accountId: 1001,
        amount: 1000,
        transactionType: "WITHDRAW",
        transactionName: "DEBIT",
    };

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        getWithdrawTransferFeeStub = sandbox.stub().resolves(0);
        updateTableValuesStub = sandbox.stub().resolves({});
        PutOperationStub = sandbox.stub().resolves({});

        const module = await esmock(
            "../../src/lambda/transactions/WithdrawAmount.js",
            {
                "../../src/services/dynamodbService.js": {
                    updateTableValues: updateTableValuesStub,
                    PutOperation: PutOperationStub,
                },
                "../../src/helpers/transactionHelper.js": {
                    getWithdrawTransferFee: getWithdrawTransferFeeStub,
                },
            },
        );

        withdrawAmount = module.withdrawAmount;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should update the balance and record a successful withdrawal", async function () {
        const result = await withdrawAmount(
            account,
            transaction,
            "accounts",
            "transactions",
        );

        expect(result.statusCode).to.equal(201);
        expect(JSON.parse(result.body).data.status).to.equal("SUCCESS");

        expect(getWithdrawTransferFeeStub.calledOnceWithExactly(101)).to.equal(true);
        expect(updateTableValuesStub.calledOnceWithExactly(
            "accounts",
            { accountId: 1001 },
            { balance: 19000 },
        )).to.equal(true);

        expect(PutOperationStub.calledOnce).to.equal(true);
        expect(PutOperationStub.firstCall.args).to.deep.equal([
            "transactions",
            { ...transaction, status: "SUCCESS", fee: 0 },
            "transactionId",
        ]);
    });

    it("should subtract the withdrawal fee from the balance", async function () {
        getWithdrawTransferFeeStub.resolves(20);

        await withdrawAmount(
            account,
            transaction,
            "accounts",
            "transactions",
        );

        expect(updateTableValuesStub.firstCall.args[2]).to.deep.equal({
            balance: 18980,
        });
        expect(PutOperationStub.firstCall.args[1].fee).to.equal(20);
    });

    it("should return transaction data without the fee field", async function () {
        getWithdrawTransferFeeStub.resolves(20);

        const result = await withdrawAmount(
            account,
            transaction,
            "accounts",
            "transactions",
        );

        expect(JSON.parse(result.body).data).to.deep.equal({
            ...transaction,
            status: "SUCCESS",
        });
    });
});