
import { describe, it } from "mocha";
import { expect } from "chai";
import { validation } from "../../src/validations/transactionValidation.js";

describe("Transaction Validation", function () {

    const expectFailure = (
        result: any,
        message: string,
        statusCode: number,
    ) => {
        expect(result.success).to.equal(false);
        expect(result.error).to.exist;
        expect(result.error.statusCode).to.equal(statusCode);

        const body = JSON.parse(result.error.body);
        expect(body.success).to.equal(false);
        expect(body.message).to.equal(message);
    };

    it("should return an error when accountId is missing", function () {
        const result = validation({
            transactionType: "DEPOSIT",
            amount: 100,
        });

        expectFailure(
            result,
            "transaction failed. Account ID is required",
            400,
        );
    });

    it("should return an error when accountId is not a number", function () {
        const result = validation({
            accountId: "2001",
            transactionType: "DEPOSIT",
            amount: 100,
        });

        expectFailure(
            result,
            "transaction failed. Transaction account Id must be a valid number",
            400,
        );
    });

    it("should return an error when accountId is not an integer", function () {
        const result = validation({
            accountId: 2001.5,
            transactionType: "DEPOSIT",
            amount: 100,
        });

        expectFailure(
            result,
            "transaction failed. Transaction account Id must be a valid number",
            400,
        );
    });

    it("should return an error when transactionType is missing", function () {
        const result = validation({
            accountId: 2001,
            amount: 100,
        });

        expectFailure(
            result,
            "transaction failed. Transaction type is required",
            400,
        );
    });

    it("should return an error when amount is missing", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
        });

        expectFailure(
            result,
            "transaction failed. Amount to be transfered to be specified",
            400,
        );
    });

    it("should return an error when amount is not a number", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: "100",
        });

        expectFailure(
            result,
            "transaction failed. Transaction amount must be a valid number and the amount should be more than zero",
            422,
        );
    });

    it("should return an error when amount is NaN", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: NaN,
        });

        expectFailure(
            result,
            "transaction failed. Transaction amount must be a valid number and the amount should be more than zero",
            422,
        );
    });

    it("should return an error when amount is infinite", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: Infinity,
        });

        expectFailure(
            result,
            "transaction failed. Transaction amount must be a valid number and the amount should be more than zero",
            422,
        );
    });

    it("should return an error when amount is zero", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: 0,
        });

        expectFailure(
            result,
            "transaction failed. Transaction amount must be a valid number and the amount should be more than zero",
            422,
        );
    });

    it("should return an error when amount is negative", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: -100,
        });

        expectFailure(
            result,
            "transaction failed. Transaction amount must be a valid number and the amount should be more than zero",
            422,
        );
    });

    it("should return an error when transfer destination account ID is missing", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "TRANSFER",
            amount: 100,
        });

        expectFailure(
            result,
            "transaction failed.destination account id is required ",
            400,
        );
    });

    it("should return an error when destination account ID is not a number", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "TRANSFER",
            amount: 100,
            toAccountID: "3001",
        });

        expectFailure(
            result,
            "transaction failed.  Destination account ID must be a valid integer ",
            422,
        );
    });

    it("should return an error when destination account ID is not an integer", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "TRANSFER",
            amount: 100,
            toAccountID: 3001.5,
        });

        expectFailure(
            result,
            "transaction failed.  Destination account ID must be a valid integer ",
            422,
        );
    });

    it("should return an error when customerId is not a number", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: 100,
            customerId: "1001",
        });

        expectFailure(
            result,
            "transaction failed.  Customer ID is required and it should be a number. ",
            422,
        );
    });

    it("should return an error when customerId is not an integer", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: 100,
            customerId: 1001.5,
        });

        expectFailure(
            result,
            "transaction failed.  Customer ID is required and it should be a number. ",
            422,
        );
    });

    it("should successfully validate a deposit transaction", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "DEPOSIT",
            amount: 100,
        });

        expect(result).to.deep.equal({
            success: true,
        });
    });

    it("should successfully validate a transfer transaction", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "TRANSFER",
            amount: 100,
            toAccountID: 3001,
            customerId: 1001,
        });

        expect(result).to.deep.equal({
            success: true,
        });
    });

    it("should successfully validate a transaction with a valid customerId", function () {
        const result = validation({
            accountId: 2001,
            transactionType: "WITHDRAW",
            amount: 100,
            customerId: 1001,
        });

        expect(result).to.deep.equal({
            success: true,
        });
    });
});
