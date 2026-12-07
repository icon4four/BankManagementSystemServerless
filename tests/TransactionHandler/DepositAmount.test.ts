import { describe, it, beforeEach, afterEach } from "mocha";
import { expect } from "chai";
import sinon from "sinon";
import esmock from "esmock";

describe("Deposit Amount", function () {
    let sandbox: sinon.SinonSandbox;
    let getDepositFeeStub: sinon.SinonStub;
    let updateTableValuesStub: sinon.SinonStub;
    let PutOperationStub: sinon.SinonStub;
    let depositAmount: (account: any, transaction: any, accountTable: string, transactionTable: string) => Promise<any>;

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
        transactionType: "DEPOSIT",
        transactionName: "CREDIT",
    };

    beforeEach(async function () {
        sandbox = sinon.createSandbox();

        getDepositFeeStub = sandbox.stub().resolves(0);
        updateTableValuesStub = sandbox.stub().resolves({});
        PutOperationStub = sandbox.stub().resolves({});

        const module = await esmock(
            "../../src/lambda/transactions/DepositAmount.js",
            {
                "../../src/services/dynamodbService.js": {
                    updateTableValues: updateTableValuesStub,
                    PutOperation: PutOperationStub,
                },
                "../../src/helpers/transactionHelper.js": {
                    getDepositFee: getDepositFeeStub,
                },
            },
        );

        depositAmount = module.depositAmount;
    });

    afterEach(function () {
        sandbox.restore();
    });

    it("should update the account balance and record a successful deposit", async function () {
        const result = await depositAmount(
            account,
            transaction,
            "accounts",
            "transactions",
        );

        expect(result.statusCode).to.equal(201);
        expect(JSON.parse(result.body).data.status).to.equal("SUCCESS");

        expect(getDepositFeeStub.calledOnce).to.equal(true);
        expect(updateTableValuesStub.calledOnceWithExactly(
            "accounts",
            { accountId: 1001 },
            { balance: 21000 },
        )).to.equal(true);

        expect(PutOperationStub.calledOnce).to.equal(true);
        expect(PutOperationStub.firstCall.args).to.deep.equal([
            "transactions",
            { ...transaction, status: "SUCCESS", fee: 0 },
            "transactionId",
        ]);
    });

    it("should subtract the deposit fee from the credited amount", async function () {
        getDepositFeeStub.resolves(25);

        const result = await depositAmount(
            account,
            transaction,
            "accounts",
            "transactions",
        );

        expect(result.statusCode).to.equal(201);
        expect(updateTableValuesStub.firstCall.args[2]).to.deep.equal({
            balance: 20975,
        });
        expect(PutOperationStub.firstCall.args[1].fee).to.equal(25);
    });

    it("should return the transaction data without the fee field", async function () {
        getDepositFeeStub.resolves(25);

        const result = await depositAmount(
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